import {
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from "lucide-react";
import type { AudioSource, PlaybackSpeed, VoiceEngine } from "../types/book";

interface AudioPlayerBarProps {
  source: AudioSource;
  hasExplanation: boolean;
  hasChapterLesson: boolean;
  voiceEngine: VoiceEngine;
  speed: PlaybackSpeed;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  activeSentenceIndex: number | null;
  totalSentences: number;
  canPrevStep: boolean;
  canNextStep: boolean;
  error: string | null;
  onSourceChange: (source: AudioSource) => void;
  onVoiceEngineChange: (engine: VoiceEngine) => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  onTogglePlay: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onDismissError: () => void;
}

const SPEED_OPTIONS: PlaybackSpeed[] = [0.75, 1, 1.25, 1.5];

export function AudioPlayerBar({
  source,
  hasExplanation,
  hasChapterLesson,
  voiceEngine,
  speed,
  isPlaying,
  isLoadingAudio,
  activeSentenceIndex,
  totalSentences,
  canPrevStep,
  canNextStep,
  error,
  onSourceChange,
  onVoiceEngineChange,
  onSpeedChange,
  onTogglePlay,
  onPrevStep,
  onNextStep,
  onDismissError,
}: AudioPlayerBarProps) {
  const progressPct =
    activeSentenceIndex !== null && totalSentences > 0
      ? Math.round(((activeSentenceIndex + 1) / totalSentences) * 100)
      : 0;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 border-t transition-colors"
      style={{
        backgroundColor: "var(--gb-surface)",
        borderColor: "var(--gb-border)",
        boxShadow: "0 -4px 20px rgba(0,0,0,0.06)",
      }}
    >
      {/* Thin live audio sentence progress indicator */}
      <div className="h-[2px] w-full" style={{ backgroundColor: "var(--gb-surface-muted)" }}>
        <div
          className="h-full transition-all duration-200"
          style={{
            width: `${progressPct}%`,
            backgroundColor: "var(--gb-accent)",
          }}
        />
      </div>

      {/* Inline error toast if TTS encounters an issue */}
      {error && (
        <div
          role="alert"
          className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 border-b px-4 py-2 text-xs sm:px-6"
          style={{
            backgroundColor: "var(--gb-accent-soft)",
            borderColor: "var(--gb-border)",
            color: "var(--gb-ink)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span>{error}</span>
            {voiceEngine === "gemini" && (
              <button
                type="button"
                onClick={() => {
                  onDismissError();
                  onVoiceEngineChange("browser");
                }}
                className="underline font-semibold cursor-pointer"
                style={{ color: "var(--gb-accent)" }}
              >
                Switch to Browser Voice
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss audio error"
            className="p-1 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:flex-nowrap sm:px-6 lg:px-8">
        {/* Left: Audio Source Switcher (Original vs Simplified vs Chapter Lesson) */}
        <div className="flex items-center gap-2.5 min-w-0">
          <Volume2 className="hidden h-4 w-4 shrink-0 sm:block" style={{ color: "var(--gb-accent)" }} />
          <div
            className="inline-flex items-center gap-0.5 rounded-lg p-0.5"
            style={{ backgroundColor: "var(--gb-surface-muted)" }}
            role="group"
            aria-label="Read aloud source"
          >
            <button
              type="button"
              onClick={() => onSourceChange("original")}
              className="rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                backgroundColor: source === "original" ? "var(--gb-surface)" : "transparent",
                color: source === "original" ? "var(--gb-ink)" : "var(--gb-ink-muted)",
              }}
            >
              Original
            </button>
            <button
              type="button"
              onClick={() => onSourceChange("explanation")}
              title={
                hasExplanation
                  ? "Listen to Golpo Buri's simplified explanation"
                  : "Generates and listens to Golpo Buri's simplified explanation"
              }
              className="rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                backgroundColor: source === "explanation" ? "var(--gb-surface)" : "transparent",
                color: source === "explanation" ? "var(--gb-ink)" : "var(--gb-ink-muted)",
              }}
            >
              Simplified
            </button>
            <button
              type="button"
              onClick={() => onSourceChange("lesson")}
              title={
                hasChapterLesson
                  ? "Listen to What We Learned from This Chapter"
                  : "Generates and listens to this chapter's summary and lesson"
              }
              className="rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                backgroundColor: source === "lesson" ? "var(--gb-surface)" : "transparent",
                color: source === "lesson" ? "var(--gb-ink)" : "var(--gb-ink-muted)",
              }}
            >
              Lesson
            </button>
          </div>
        </div>

        {/* Center: Step Previous · Play/Pause · Step Next + Sentence Counter */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onPrevStep}
            disabled={!canPrevStep}
            aria-label="Previous step"
            title="Previous step"
            className="flex h-9 w-9 items-center justify-center rounded-lg border transition-colors disabled:opacity-35 cursor-pointer"
            style={{
              borderColor: "var(--gb-border)",
              color: "var(--gb-ink)",
            }}
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause read aloud" : "Play read aloud"}
            className="inline-flex h-10 min-w-[104px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
            style={{
              backgroundColor: "var(--gb-accent)",
              color: "var(--gb-accent-ink)",
            }}
          >
            {isLoadingAudio ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Speaking…</span>
              </>
            ) : isPlaying ? (
              <>
                <Pause className="h-4 w-4" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>Read Aloud</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNextStep}
            disabled={!canNextStep}
            aria-label="Next step"
            title="Next step"
            className="flex h-9 w-9 items-center justify-center rounded-lg border transition-colors disabled:opacity-35 cursor-pointer"
            style={{
              borderColor: "var(--gb-border)",
              color: "var(--gb-ink)",
            }}
          >
            <SkipForward className="h-4 w-4" />
          </button>

          <span
            className="hidden text-xs tabular-nums whitespace-nowrap md:inline-block ml-1"
            style={{ color: "var(--gb-ink-muted)" }}
          >
            {activeSentenceIndex !== null
              ? `Sentence ${activeSentenceIndex + 1} / ${totalSentences}`
              : totalSentences > 0
                ? `${totalSentences} sentences`
                : "Ready"}
          </span>
        </div>

        {/* Right: Speed Selector (0.75x, 1x, 1.25x, 1.5x) & Voice Engine Toggle */}
        <div className="flex items-center gap-2">
          <div
            className="inline-flex items-center gap-0.5 rounded-lg p-0.5"
            style={{ backgroundColor: "var(--gb-surface-muted)" }}
            role="group"
            aria-label="Playback speed"
          >
            {SPEED_OPTIONS.map((opt) => {
              const active = speed === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onSpeedChange(opt)}
                  className="rounded-md px-2 py-1 text-xs font-medium tabular-nums whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? "var(--gb-surface)" : "transparent",
                    color: active ? "var(--gb-ink)" : "var(--gb-ink-muted)",
                  }}
                >
                  {opt}x
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onVoiceEngineChange(voiceEngine === "gemini" ? "browser" : "gemini")}
            title={
              voiceEngine === "gemini"
                ? "Using Golpo Buri AI natural voice. Click to switch to instant browser voice."
                : "Using instant browser voice. Click to switch to Golpo Buri AI natural voice."
            }
            className="hidden lg:inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
            style={{
              borderColor: "var(--gb-border)",
              color: "var(--gb-ink-secondary)",
              backgroundColor: "var(--gb-canvas)",
            }}
          >
            {voiceEngine === "gemini" ? "AI Voice" : "Browser Voice"}
          </button>
        </div>
      </div>
    </div>
  );
}
