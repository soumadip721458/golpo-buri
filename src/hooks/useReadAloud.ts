import { useCallback, useEffect, useRef, useState } from "react";
import type { AudioSource, ExplanationLanguage, PlaybackSpeed } from "../types/book";

interface UseReadAloudOptions {
  sentences: string[];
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

/**
 * Deterministically picks the warmest female Bengali/Indian voice available
 * in the browser so fallback speech stays strictly female and consistent.
 */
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

export function useReadAloud({
  sentences,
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
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const inflightFetchRef = useRef<Map<string, Promise<string>>>(new Map());
  const lockedBrowserVoiceRef = useRef<Map<string, SpeechSynthesisVoice | null>>(new Map());
  const playbackRunIdRef = useRef(0);
  const isPausedRef = useRef(false);
  const currentIndexRef = useRef<number>(0);

  const sentencesRef = useRef(sentences);
  const sourceRef = useRef(source);
  const languageRef = useRef(language);
  const speedRef = useRef(speed);
  const onCompleteRef = useRef(onComplete);

  sentencesRef.current = sentences;
  sourceRef.current = source;
  languageRef.current = language;
  speedRef.current = speed;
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
          throw new Error(data.error || "Unable to synthesize Golpo Buri's voice.");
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

  const speakWithLockedBrowserFallback = useCallback(
    (text: string, index: number, runId: number, advance: (nextIdx: number, id: number) => void) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setError("Voice playback is temporarily unavailable. Please try again shortly.");
        setIsPlaying(false);
        setIsLoadingAudio(false);
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const langTag = getSpeechLangTag(languageRef.current, text);
      utterance.lang = langTag;
      utterance.rate = speedRef.current;
      // Slightly softer, warm grandmotherly pitch
      utterance.pitch = 0.92;

      const voices = window.speechSynthesis.getVoices();
      let chosenVoice = lockedBrowserVoiceRef.current.get(langTag) ?? null;
      if (!chosenVoice && voices.length > 0) {
        chosenVoice = selectLockedGrandmotherBrowserVoice(voices, langTag);
        lockedBrowserVoiceRef.current.set(langTag, chosenVoice);
      }
      if (chosenVoice) {
        utterance.voice = chosenVoice;
      }

      utterance.onend = () => {
        if (runId !== playbackRunIdRef.current || isPausedRef.current) return;
        advance(index + 1, runId);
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

      // Primary: Locked Golpo Buri Gemini TTS voice ("Kore") with 1-sentence lookahead prefetching
      try {
        setIsLoadingAudio(true);
        const audioUrl = await fetchGeminiAudioUrl(text, sourceRef.current);
        if (runId !== playbackRunIdRef.current) return;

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
          speakWithLockedBrowserFallback(text, index, runId, (nextIdx, id) => {
            void speakSentenceAt(nextIdx, id);
          });
        };

        setIsLoadingAudio(false);
        setIsPlaying(true);
        await audio.play();
      } catch {
        if (runId !== playbackRunIdRef.current) return;
        // Seamless automatic fallback to locked female Bengali/Indian Browser voice
        speakWithLockedBrowserFallback(text, index, runId, (nextIdx, id) => {
          void speakSentenceAt(nextIdx, id);
        });
      }
    },
    [cleanupActiveAudio, fetchGeminiAudioUrl, speakWithLockedBrowserFallback]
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

    if (isPausedRef.current && audioRef.current) {
      isPausedRef.current = false;
      setIsPlaying(true);
      void audioRef.current.play().catch(() => {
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
    setIsPlaying(false);
    setIsLoadingAudio(false);

    if (audioRef.current) {
      audioRef.current.pause();
    } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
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
