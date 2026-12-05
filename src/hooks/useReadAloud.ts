import { useCallback, useEffect, useRef, useState } from "react";
import type { AudioSource, ExplanationLanguage, PlaybackSpeed } from "../types/book";
import { splitSentenceAtCommas, type SpokenChunk } from "../utils/sentences";

interface UseReadAloudOptions {
  chunks: SpokenChunk[];
  source: AudioSource;
  language: ExplanationLanguage;
  speed: PlaybackSpeed;
  onComplete?: () => void;
}

export interface ReadAloudController {
  isPlaying: boolean;
  isLoadingAudio: boolean;
  activeSentenceIndex: number | null;
  error: string | null;
  play: () => void;
  pause: () => void;
  stop: () => void;
  togglePlayPause: () => void;
  playFromSentence: (index: number) => void;
  clearError: () => void;
}

const COMMA_PAUSE_MS = 250;
// Guarantee audio starts speaking within ~900ms — if streaming TTS takes longer,
// instantly speak this sentence with the locked warm female browser voice while
// pre-fetching the next sentence's Gemini voice in the background.
const STREAM_FIRST_CHUNK_DEADLINE_MS = 900;
const PCM_SAMPLE_RATE = 24000;

const FEMALE_VOICE_HINTS = [
  "tanishaa",
  "nabanita",
  "swara",
  "neerja",
  "heera",
  "priya",
  "aditi",
  "raveena",
  "veena",
  "lekha",
  "kalpana",
  "kavya",
  "ananya",
  "female",
  "woman",
  "samantha",
  "karen",
  "moira",
  "tessa",
  "victoria",
  "zira",
  "aria",
  "jenny",
  "sara",
  "google हिन्दी",
  "google বাংলা",
];

const MALE_VOICE_HINTS = [
  "bashkar",
  "pradeep",
  "madhur",
  "prabhat",
  "ravi",
  "hemant",
  "male",
  "david",
  "mark",
  "daniel",
  "alex",
  "fred",
  "arthur",
  "rishi",
];

function getSpeechLangTag(language: ExplanationLanguage, text: string): string {
  if (/[\u0980-\u09FF]/.test(text)) {
    return "bn-IN";
  }
  if (language === "hinglish") {
    return "en-IN";
  }
  return "en-IN";
}

function selectLockedGrandmotherBrowserVoice(
  voices: SpeechSynthesisVoice[],
  langTag: string
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  const isBengali = langTag.toLowerCase().startsWith("bn");
  const isFemaleMatch = (v: SpeechSynthesisVoice) => {
    const name = v.name.toLowerCase();
    return FEMALE_VOICE_HINTS.some((hint) => name.includes(hint));
  };
  const isMaleMatch = (v: SpeechSynthesisVoice) => {
    const name = v.name.toLowerCase();
    return MALE_VOICE_HINTS.some((hint) => name.includes(hint));
  };

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const lang = v.lang.toLowerCase();
    let score = 0;

    if (isBengali) {
      if (lang === "bn-in") score += 120;
      else if (lang === "bn-bd" || lang.startsWith("bn")) score += 110;
      else if (lang === "en-in" || lang === "hi-in") score += 40;
    } else {
      if (lang === "en-in") score += 100;
      else if (lang === "en-gb") score += 70;
      else if (lang.startsWith("en")) score += 60;
      else if (lang === "hi-in" || lang === "bn-in") score += 50;
    }

    if (isFemaleMatch(v)) score += 60;
    if (isMaleMatch(v)) score -= 80;
    if (v.name.toLowerCase().includes("natural") || v.name.toLowerCase().includes("google")) {
      score += 15;
    }
    return score;
  };

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    const s = scoreVoice(voice);
    if (s > bestScore) {
      bestScore = s;
      best = voice;
    }
  }
  return best;
}

function decodeBase64PcmToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const byteLen = binary.length - (binary.length % 2);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(new ArrayBuffer(int16.length * 4));
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

function concatFloat32Arrays(arrays: Float32Array<ArrayBuffer>[]): Float32Array<ArrayBuffer> {
  const totalLen = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const result = new Float32Array(new ArrayBuffer(totalLen * 4));
  let offset = 0;
  for (const arr of arrays) {
    result.set(arr, offset);
    offset += arr.length;
  }
  return result;
}

export function useReadAloud({
  chunks,
  source,
  language,
  speed,
  onComplete,
}: UseReadAloudOptions): ReadAloudController {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activePcmSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const activeStreamAbortRef = useRef<AbortController | null>(null);
  const pauseTimerRef = useRef<number | null>(null);

  // Two instant caches: WAV ObjectURL cache (from background prefetch) + PCM Float32 cache (from streaming TTS)
  const wavCacheRef = useRef<Map<string, string>>(new Map());
  const pcmCacheRef = useRef<Map<string, Float32Array<ArrayBuffer>>>(new Map());
  const inflightPrefetchRef = useRef<Map<string, Promise<string>>>(new Map());
  const lockedBrowserVoiceRef = useRef<Map<string, SpeechSynthesisVoice | null>>(new Map());

  const playbackRunIdRef = useRef(0);
  const isPausedRef = useRef(false);
  const isPcmModeRef = useRef(false);
  const currentIndexRef = useRef<number>(0);

  const chunksRef = useRef(chunks);
  const sourceRef = useRef(source);
  const languageRef = useRef(language);
  const speedRef = useRef(speed);
  const onCompleteRef = useRef(onComplete);

  chunksRef.current = chunks;
  sourceRef.current = source;
  languageRef.current = language;
  speedRef.current = speed;
  onCompleteRef.current = onComplete;

  const getAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new AudioCtx({ sampleRate: PCM_SAMPLE_RATE });
    }
    return audioCtxRef.current;
  }, []);

  const clearPauseTimer = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
  }, []);

  const stopPcmSources = useCallback(() => {
    if (activeStreamAbortRef.current) {
      activeStreamAbortRef.current.abort();
      activeStreamAbortRef.current = null;
    }
    for (const src of activePcmSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
    }
    activePcmSourcesRef.current = [];
    isPcmModeRef.current = false;
  }, []);

  const cleanupActiveAudio = useCallback(() => {
    clearPauseTimer();
    stopPcmSources();
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [clearPauseTimer, stopPcmSources]);

  const stop = useCallback(() => {
    playbackRunIdRef.current += 1;
    isPausedRef.current = false;
    cleanupActiveAudio();
    setIsPlaying(false);
    setIsLoadingAudio(false);
    setActiveSentenceIndex(null);
  }, [cleanupActiveAudio]);

  // Preload browser speech voices cleanly once available
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const warmVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        lockedBrowserVoiceRef.current.set("bn-IN", selectLockedGrandmotherBrowserVoice(voices, "bn-IN"));
        lockedBrowserVoiceRef.current.set("en-IN", selectLockedGrandmotherBrowserVoice(voices, "en-IN"));
      }
    };
    warmVoices();
    window.speechSynthesis.onvoiceschanged = warmVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // Apply playback speed live whenever changed
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
    for (const src of activePcmSourcesRef.current) {
      try {
        src.playbackRate.value = speed;
      } catch {
        // Ignore stopped source
      }
    }
  }, [speed]);

  // Prefetch WAV silently in background so sentences are cached in 0ms
  const prefetchGeminiWav = useCallback(
    async (text: string, mode: AudioSource): Promise<string> => {
      const cacheKey = `${mode}::${text}`;
      const cached = wavCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const existing = inflightPrefetchRef.current.get(cacheKey);
      if (existing) return existing;

      const promise = (async () => {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, mode }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };

        if (!res.ok || !data.audioBase64) {
          throw new Error(data.error || "Unable to synthesize Golpo Buri's voice.");
        }

        const binaryStr = atob(data.audioBase64);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
        const url = URL.createObjectURL(blob);
        wavCacheRef.current.set(cacheKey, url);
        return url;
      })();

      inflightPrefetchRef.current.set(cacheKey, promise);
      try {
        return await promise;
      } finally {
        inflightPrefetchRef.current.delete(cacheKey);
      }
    },
    []
  );

  // Stop playback when the text source or step chunks change, and silently pre-warm sentence 0
  const chunksSignature = `${source}::${chunks.map((c) => c.text).join("|")}`;
  useEffect(() => {
    stop();
    if (chunks.length > 0 && chunks[0].text.trim()) {
      // Silently warm up sentence 0 so clicking Play has 0ms wait!
      const timer = window.setTimeout(() => {
        void prefetchGeminiWav(chunks[0].text, source).catch(() => {});
      }, 250);
      return () => window.clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chunksSignature]);

  // Cleanup cached Object URLs, AudioContext, and timers on unmount
  useEffect(() => {
    return () => {
      cleanupActiveAudio();
      wavCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      wavCacheRef.current.clear();
      pcmCacheRef.current.clear();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [cleanupActiveAudio]);

  const scheduleAfterPause = useCallback(
    (delayMs: number, runId: number, callback: () => void) => {
      clearPauseTimer();
      pauseTimerRef.current = window.setTimeout(() => {
        pauseTimerRef.current = null;
        if (runId !== playbackRunIdRef.current || isPausedRef.current) return;
        callback();
      }, delayMs);
    },
    [clearPauseTimer]
  );

  /**
   * Instant Locked Female Browser Speech fallback:
   * Starts in ~50ms with zero network wait, splitting at commas (250ms breath)
   * and respecting 480ms–900ms sentence/paragraph pauses.
   */
  const speakWithLockedBrowserFallback = useCallback(
    (
      chunk: SpokenChunk,
      index: number,
      runId: number,
      advance: (nextIdx: number, id: number) => void
    ) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setError("Voice playback is temporarily unavailable. Please try again shortly.");
        setIsPlaying(false);
        setIsLoadingAudio(false);
        return;
      }

      window.speechSynthesis.cancel();
      const clauses = splitSentenceAtCommas(chunk.text);
      const langTag = getSpeechLangTag(languageRef.current, chunk.text);
      const voices = window.speechSynthesis.getVoices();
      let chosenVoice = lockedBrowserVoiceRef.current.get(langTag) ?? null;
      if (!chosenVoice && voices.length > 0) {
        chosenVoice = selectLockedGrandmotherBrowserVoice(voices, langTag);
        lockedBrowserVoiceRef.current.set(langTag, chosenVoice);
      }

      const speakClause = (clauseIdx: number) => {
        if (runId !== playbackRunIdRef.current || isPausedRef.current) return;

        if (clauseIdx >= clauses.length) {
          const isFinalChunk = index + 1 >= chunksRef.current.length;
          if (isFinalChunk) {
            advance(index + 1, runId);
          } else {
            scheduleAfterPause(chunk.pauseAfterMs, runId, () => advance(index + 1, runId));
          }
          return;
        }

        const clauseText = clauses[clauseIdx];
        const utterance = new SpeechSynthesisUtterance(clauseText);
        utterance.lang = langTag;
        utterance.rate = speedRef.current;

        const trimmedClause = clauseText.trim();
        if (/\?["'”’)\]]*$/.test(trimmedClause)) {
          utterance.pitch = 0.98;
        } else if (/!["'”’)\]]*$/.test(trimmedClause)) {
          utterance.pitch = 0.96;
        } else {
          utterance.pitch = 0.91;
        }

        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }

        utterance.onend = () => {
          if (runId !== playbackRunIdRef.current || isPausedRef.current) return;
          if (clauseIdx + 1 < clauses.length) {
            scheduleAfterPause(COMMA_PAUSE_MS, runId, () => speakClause(clauseIdx + 1));
          } else {
            speakClause(clauseIdx + 1);
          }
        };

        utterance.onerror = (ev) => {
          if (ev.error === "canceled" || ev.error === "interrupted") return;
          if (runId !== playbackRunIdRef.current) return;
          setError("Golpo Buri's audio paused unexpectedly. Please click Read Aloud to continue.");
          setIsPlaying(false);
          setIsLoadingAudio(false);
        };

        setIsLoadingAudio(false);
        setIsPlaying(true);
        window.speechSynthesis.speak(utterance);
      };

      speakClause(0);
    },
    [scheduleAfterPause]
  );

  /**
   * Plays a cached Float32Array PCM buffer immediately via AudioContext (0ms wait).
   */
  const playCachedPcmBuffer = useCallback(
    async (
      pcm: Float32Array<ArrayBuffer>,
      chunk: SpokenChunk,
      index: number,
      runId: number,
      advance: (nextIdx: number, id: number) => void
    ): Promise<boolean> => {
      const ctx = getAudioContext();
      if (!ctx || pcm.length === 0) return false;

      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      if (runId !== playbackRunIdRef.current) return true;

      stopPcmSources();
      isPcmModeRef.current = true;

      const audioBuffer = ctx.createBuffer(1, pcm.length, PCM_SAMPLE_RATE);
      audioBuffer.copyToChannel(pcm, 0);

      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.playbackRate.value = speedRef.current;
      src.connect(ctx.destination);
      activePcmSourcesRef.current = [src];

      src.onended = () => {
        if (runId !== playbackRunIdRef.current || isPausedRef.current) return;
        isPcmModeRef.current = false;
        const isFinalChunk = index + 1 >= chunksRef.current.length;
        if (isFinalChunk) {
          advance(index + 1, runId);
        } else {
          scheduleAfterPause(chunk.pauseAfterMs, runId, () => advance(index + 1, runId));
        }
      };

      setIsLoadingAudio(false);
      setIsPlaying(true);
      src.start(0);
      return true;
    },
    [getAudioContext, scheduleAfterPause, stopPcmSources]
  );

  /**
   * Streams sentence audio from /api/tts-stream (24kHz PCM chunks) with a strict
   * 900ms first-chunk deadline so playback never stalls on slow responses.
   */
  const streamGeminiPcmOrFallback = useCallback(
    async (
      chunk: SpokenChunk,
      index: number,
      runId: number,
      mode: AudioSource,
      advance: (nextIdx: number, id: number) => void
    ): Promise<void> => {
      const ctx = getAudioContext();
      if (!ctx) {
        speakWithLockedBrowserFallback(chunk, index, runId, advance);
        return;
      }
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }

      const controller = new AbortController();
      activeStreamAbortRef.current = controller;

      let firstChunkReceived = false;
      let fellBackToBrowser = false;

      const deadlineTimer = window.setTimeout(() => {
        if (!firstChunkReceived && runId === playbackRunIdRef.current && !isPausedRef.current) {
          fellBackToBrowser = true;
          controller.abort();
          speakWithLockedBrowserFallback(chunk, index, runId, advance);
        }
      }, STREAM_FIRST_CHUNK_DEADLINE_MS);

      try {
        const res = await fetch("/api/tts-stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: chunk.text, mode }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error("Stream unavailable");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let sseBuffer = "";
        let nextStartTime = 0;
        const collectedChunks: Float32Array<ArrayBuffer>[] = [];
        let lastScheduledNode: AudioBufferSourceNode | null = null;
        isPcmModeRef.current = true;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (runId !== playbackRunIdRef.current || fellBackToBrowser) {
            reader.cancel().catch(() => {});
            return;
          }

          sseBuffer += decoder.decode(value, { stream: true });
          const events = sseBuffer.split("\n\n");
          sseBuffer = events.pop() || "";

          for (const rawEvent of events) {
            const line = rawEvent
              .split("\n")
              .find((l) => l.startsWith("data:"));
            if (!line) continue;

            const payloadStr = line.slice(5).trim();
            if (!payloadStr) continue;

            let parsed: { pcm?: string; done?: boolean; error?: string };
            try {
              parsed = JSON.parse(payloadStr) as { pcm?: string; done?: boolean; error?: string };
            } catch {
              continue;
            }

            if (parsed.error) {
              throw new Error(parsed.error);
            }

            if (parsed.pcm) {
              const floatSamples = decodeBase64PcmToFloat32(parsed.pcm);
              if (floatSamples.length === 0) continue;

              if (!firstChunkReceived) {
                firstChunkReceived = true;
                window.clearTimeout(deadlineTimer);
                setIsLoadingAudio(false);
                setIsPlaying(true);
                nextStartTime = ctx.currentTime + 0.02;
              }

              collectedChunks.push(floatSamples);

              const audioBuf = ctx.createBuffer(1, floatSamples.length, PCM_SAMPLE_RATE);
              audioBuf.copyToChannel(floatSamples, 0);

              const src = ctx.createBufferSource();
              src.buffer = audioBuf;
              src.playbackRate.value = speedRef.current;
              src.connect(ctx.destination);

              const startAt = Math.max(ctx.currentTime + 0.01, nextStartTime);
              src.start(startAt);
              const scaledDuration = audioBuf.duration / Math.max(0.5, speedRef.current);
              nextStartTime = startAt + scaledDuration;

              activePcmSourcesRef.current.push(src);
              lastScheduledNode = src;
            }
          }
        }

        window.clearTimeout(deadlineTimer);

        if (runId !== playbackRunIdRef.current || fellBackToBrowser) return;

        if (!firstChunkReceived || !lastScheduledNode) {
          speakWithLockedBrowserFallback(chunk, index, runId, advance);
          return;
        }

        // Cache concatenated PCM so replaying this sentence is 0ms
        const cacheKey = `${mode}::${chunk.text}`;
        pcmCacheRef.current.set(cacheKey, concatFloat32Arrays(collectedChunks));

        const finishSentence = () => {
          if (runId !== playbackRunIdRef.current || isPausedRef.current) return;
          isPcmModeRef.current = false;
          const isFinalChunk = index + 1 >= chunksRef.current.length;
          if (isFinalChunk) {
            advance(index + 1, runId);
          } else {
            scheduleAfterPause(chunk.pauseAfterMs, runId, () => advance(index + 1, runId));
          }
        };

        // Attach completion callback on the final scheduled chunk (or fire immediately if already past)
        if (nextStartTime <= ctx.currentTime + 0.02) {
          finishSentence();
        } else {
          lastScheduledNode.onended = finishSentence;
        }
      } catch {
        window.clearTimeout(deadlineTimer);
        if (fellBackToBrowser || runId !== playbackRunIdRef.current) return;
        // If we already played partial audio, don't abruptly double-speak; only fallback if silent
        if (!firstChunkReceived) {
          speakWithLockedBrowserFallback(chunk, index, runId, advance);
        }
      }
    },
    [getAudioContext, scheduleAfterPause, speakWithLockedBrowserFallback]
  );

  const speakSentenceAt = useCallback(
    async (index: number, runId: number) => {
      const list = chunksRef.current;
      if (runId !== playbackRunIdRef.current) return;

      if (index < 0 || index >= list.length) {
        setIsPlaying(false);
        setIsLoadingAudio(false);
        setActiveSentenceIndex(null);
        isPausedRef.current = false;
        onCompleteRef.current?.();
        return;
      }

      const chunk = list[index];
      const mode = sourceRef.current;
      const cacheKey = `${mode}::${chunk.text}`;
      currentIndexRef.current = index;
      setActiveSentenceIndex(index);
      setError(null);

      // Immediately enter active speaking state — zero "Preparing story..." waiting screen
      setIsPlaying(true);

      // Always prefetch the next sentence in background so transitions are 0ms
      if (index + 1 < list.length) {
        const nextText = list[index + 1].text;
        const nextKey = `${mode}::${nextText}`;
        if (!wavCacheRef.current.has(nextKey) && !pcmCacheRef.current.has(nextKey)) {
          void prefetchGeminiWav(nextText, mode).catch(() => {});
        }
      }

      const advance = (nextIdx: number, id: number) => {
        void speakSentenceAt(nextIdx, id);
      };

      // Fast Path 1: Pre-warmed WAV ObjectURL in cache (0ms start)
      const cachedWavUrl = wavCacheRef.current.get(cacheKey);
      if (cachedWavUrl) {
        cleanupActiveAudio();
        const audio = new Audio(cachedWavUrl);
        audio.playbackRate = speedRef.current;
        audioRef.current = audio;

        audio.onended = () => {
          if (runId !== playbackRunIdRef.current || isPausedRef.current) return;
          const isFinalChunk = index + 1 >= chunksRef.current.length;
          if (isFinalChunk) {
            advance(index + 1, runId);
          } else {
            scheduleAfterPause(chunk.pauseAfterMs, runId, () => advance(index + 1, runId));
          }
        };

        audio.onerror = () => {
          if (runId !== playbackRunIdRef.current) return;
          speakWithLockedBrowserFallback(chunk, index, runId, advance);
        };

        setIsLoadingAudio(false);
        try {
          await audio.play();
        } catch {
          if (runId !== playbackRunIdRef.current) return;
          speakWithLockedBrowserFallback(chunk, index, runId, advance);
        }
        return;
      }

      // Fast Path 2: Previously streamed PCM buffer in cache (0ms start)
      const cachedPcm = pcmCacheRef.current.get(cacheKey);
      if (cachedPcm) {
        cleanupActiveAudio();
        const played = await playCachedPcmBuffer(cachedPcm, chunk, index, runId, advance);
        if (played) return;
      }

      // Fast Path 3: Stream live Gemini PCM chunks with strict 900ms instant-fallback to locked female browser voice
      cleanupActiveAudio();
      await streamGeminiPcmOrFallback(chunk, index, runId, mode, advance);
    },
    [
      cleanupActiveAudio,
      playCachedPcmBuffer,
      prefetchGeminiWav,
      scheduleAfterPause,
      speakWithLockedBrowserFallback,
      streamGeminiPcmOrFallback,
    ]
  );

  const playFromSentence = useCallback(
    (index: number) => {
      if (chunksRef.current.length === 0) return;
      const safeIndex = Math.max(0, Math.min(index, chunksRef.current.length - 1));
      playbackRunIdRef.current += 1;
      const runId = playbackRunIdRef.current;
      isPausedRef.current = false;
      cleanupActiveAudio();
      // Unlock AudioContext directly inside user gesture for instant playback
      const ctx = getAudioContext();
      if (ctx && ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      void speakSentenceAt(safeIndex, runId);
    },
    [cleanupActiveAudio, getAudioContext, speakSentenceAt]
  );

  const play = useCallback(() => {
    if (chunksRef.current.length === 0) return;

    if (isPausedRef.current && audioRef.current && !audioRef.current.ended) {
      isPausedRef.current = false;
      setIsPlaying(true);
      void audioRef.current.play().catch(() => {
        playFromSentence(currentIndexRef.current);
      });
      return;
    }

    if (isPausedRef.current && isPcmModeRef.current && audioCtxRef.current) {
      isPausedRef.current = false;
      setIsPlaying(true);
      void audioCtxRef.current.resume().catch(() => {
        playFromSentence(currentIndexRef.current);
      });
      return;
    }

    if (isPausedRef.current) {
      playFromSentence(currentIndexRef.current);
      return;
    }

    playFromSentence(activeSentenceIndex ?? 0);
  }, [activeSentenceIndex, playFromSentence]);

  const pause = useCallback(() => {
    isPausedRef.current = true;
    clearPauseTimer();
    setIsPlaying(false);
    setIsLoadingAudio(false);

    if (audioRef.current) {
      audioRef.current.pause();
    } else if (isPcmModeRef.current && audioCtxRef.current && audioCtxRef.current.state === "running") {
      void audioCtxRef.current.suspend().catch(() => {});
    } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
      playbackRunIdRef.current += 1;
      window.speechSynthesis.cancel();
    }
  }, [clearPauseTimer]);

  const togglePlayPause = useCallback(() => {
    if (isPlaying || isLoadingAudio) {
      pause();
    } else {
      play();
    }
  }, [isLoadingAudio, isPlaying, pause, play]);

  const clearError = useCallback(() => setError(null), []);

  return {
    isPlaying,
    isLoadingAudio,
    activeSentenceIndex,
    error,
    play,
    pause,
    stop,
    togglePlayPause,
    playFromSentence,
    clearError,
  };
}
