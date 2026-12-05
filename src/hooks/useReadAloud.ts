import { useCallback, useEffect, useRef, useState } from "react";
import type { AudioSource, ExplanationLanguage, PlaybackSpeed, VoiceEngine } from "../types/book";

interface UseReadAloudOptions {
  sentences: string[];
  source: AudioSource;
  language: ExplanationLanguage;
  speed: PlaybackSpeed;
  voiceEngine: VoiceEngine;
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

function getSpeechLangTag(language: ExplanationLanguage, text: string): string {
  // Detect Bengali unicode script in text directly so original English vs Bengali explanation gets right browser voice
  if (/[\u0980-\u09FF]/.test(text)) {
    return "bn-IN";
  }
  if (language === "hinglish") {
    return "en-IN";
  }
  return "en-US";
}

export function useReadAloud({
  sentences,
  source,
  language,
  speed,
  voiceEngine,
  onComplete,
}: UseReadAloudOptions): ReadAloudController {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const inflightFetchRef = useRef<Map<string, Promise<string>>>(new Map());
  const playbackRunIdRef = useRef(0);
  const isPausedRef = useRef(false);
  const currentIndexRef = useRef<number>(0);

  // Keep latest values in refs for async callbacks
  const sentencesRef = useRef(sentences);
  const sourceRef = useRef(source);
  const languageRef = useRef(language);
  const speedRef = useRef(speed);
  const voiceEngineRef = useRef(voiceEngine);
  const onCompleteRef = useRef(onComplete);

  sentencesRef.current = sentences;
  sourceRef.current = source;
  languageRef.current = language;
  speedRef.current = speed;
  voiceEngineRef.current = voiceEngine;
  onCompleteRef.current = onComplete;

  const cleanupActiveAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stop = useCallback(() => {
    playbackRunIdRef.current += 1;
    isPausedRef.current = false;
    cleanupActiveAudio();
    setIsPlaying(false);
    setIsLoadingAudio(false);
    setActiveSentenceIndex(null);
  }, [cleanupActiveAudio]);

  // Apply playback speed live whenever changed
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  // Stop playback when the text source or step sentences change
  const sentencesSignature = `${source}::${sentences.join("|")}`;
  useEffect(() => {
    stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentencesSignature]);

  // Cleanup cached Object URLs on unmount
  useEffect(() => {
    return () => {
      cleanupActiveAudio();
      audioCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      audioCacheRef.current.clear();
    };
  }, [cleanupActiveAudio]);

  const fetchGeminiAudioUrl = useCallback(
    async (text: string, mode: AudioSource): Promise<string> => {
      const cacheKey = `${mode}::${text}`;
      const cached = audioCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const existing = inflightFetchRef.current.get(cacheKey);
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
          throw new Error(data.error || "Unable to synthesize speech for this sentence.");
        }

        const binaryStr = atob(data.audioBase64);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
        const url = URL.createObjectURL(blob);
        audioCacheRef.current.set(cacheKey, url);
        return url;
      })();

      inflightFetchRef.current.set(cacheKey, promise);
      try {
        return await promise;
      } finally {
        inflightFetchRef.current.delete(cacheKey);
      }
    },
    []
  );

  const speakSentenceAt = useCallback(
    async (index: number, runId: number) => {
      const list = sentencesRef.current;
      if (runId !== playbackRunIdRef.current) return;

      if (index < 0 || index >= list.length) {
        setIsPlaying(false);
        setIsLoadingAudio(false);
        setActiveSentenceIndex(null);
        isPausedRef.current = false;
        onCompleteRef.current?.();
        return;
      }

      const text = list[index];
      currentIndexRef.current = index;
      setActiveSentenceIndex(index);
      setError(null);

      // Browser Web Speech API Engine
      if (voiceEngineRef.current === "browser") {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) {
          setError("Browser speech synthesis is not supported in this browser. Try Golpo Buri AI Voice.");
          setIsPlaying(false);
          return;
        }
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const langTag = getSpeechLangTag(languageRef.current, text);
        utterance.lang = langTag;
        utterance.rate = speedRef.current;

        const voices = window.speechSynthesis.getVoices();
        const matchedVoice =
          voices.find((v) => v.lang.toLowerCase() === langTag.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(langTag.slice(0, 2).toLowerCase()));
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }

        utterance.onend = () => {
          if (runId !== playbackRunIdRef.current || isPausedRef.current) return;
          void speakSentenceAt(index + 1, runId);
        };
        utterance.onerror = (ev) => {
          if (ev.error === "canceled" || ev.error === "interrupted") return;
          if (runId !== playbackRunIdRef.current) return;
          setError("Browser voice paused unexpectedly. You can switch to Golpo Buri AI Voice.");
          setIsPlaying(false);
        };

        setIsLoadingAudio(false);
        setIsPlaying(true);
        window.speechSynthesis.speak(utterance);
        return;
      }

      // Gemini 3.8 Natural TTS Engine with 1-sentence lookahead prefetching
      try {
        setIsLoadingAudio(true);
        const audioUrl = await fetchGeminiAudioUrl(text, sourceRef.current);
        if (runId !== playbackRunIdRef.current) return;

        // Prefetch next sentence silently in background for seamless flow
        if (index + 1 < list.length) {
          void fetchGeminiAudioUrl(list[index + 1], sourceRef.current).catch(() => {});
        }

        cleanupActiveAudio();
        const audio = new Audio(audioUrl);
        audio.playbackRate = speedRef.current;
        audioRef.current = audio;

        audio.onended = () => {
          if (runId !== playbackRunIdRef.current || isPausedRef.current) return;
          void speakSentenceAt(index + 1, runId);
        };

        audio.onerror = () => {
          if (runId !== playbackRunIdRef.current) return;
          setError("Audio playback failed for this sentence. Try again or switch to Browser Voice.");
          setIsPlaying(false);
          setIsLoadingAudio(false);
        };

        setIsLoadingAudio(false);
        setIsPlaying(true);
        await audio.play();
      } catch (err) {
        if (runId !== playbackRunIdRef.current) return;
        const msg = err instanceof Error ? err.message : "Could not generate AI voice audio.";
        setError(msg);
        setIsPlaying(false);
        setIsLoadingAudio(false);
      }
    },
    [cleanupActiveAudio, fetchGeminiAudioUrl]
  );

  const playFromSentence = useCallback(
    (index: number) => {
      if (sentencesRef.current.length === 0) return;
      const safeIndex = Math.max(0, Math.min(index, sentencesRef.current.length - 1));
      playbackRunIdRef.current += 1;
      const runId = playbackRunIdRef.current;
      isPausedRef.current = false;
      cleanupActiveAudio();
      void speakSentenceAt(safeIndex, runId);
    },
    [cleanupActiveAudio, speakSentenceAt]
  );

  const play = useCallback(() => {
    if (sentencesRef.current.length === 0) return;

    // Resume paused HTMLAudioElement smoothly
    if (isPausedRef.current && voiceEngineRef.current === "gemini" && audioRef.current) {
      isPausedRef.current = false;
      setIsPlaying(true);
      void audioRef.current.play().catch(() => {
        playFromSentence(currentIndexRef.current);
      });
      return;
    }

    // Resume from paused sentence
    if (isPausedRef.current) {
      playFromSentence(currentIndexRef.current);
      return;
    }

    playFromSentence(activeSentenceIndex ?? 0);
  }, [activeSentenceIndex, playFromSentence]);

  const pause = useCallback(() => {
    isPausedRef.current = true;
    setIsPlaying(false);
    setIsLoadingAudio(false);

    if (voiceEngineRef.current === "gemini" && audioRef.current) {
      audioRef.current.pause();
    } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
      // Cancel browser speech cleanly and remember current sentence index for resume
      playbackRunIdRef.current += 1;
      window.speechSynthesis.cancel();
    }
  }, []);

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
