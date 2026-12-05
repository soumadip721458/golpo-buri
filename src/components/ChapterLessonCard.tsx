import { useState } from "react";
import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Heart,
  Loader2,
  Pause,
  RefreshCw,
  Volume2,
} from "lucide-react";
import type { ChapterLesson, ExplanationLanguage } from "../types/book";
import type { ExplanationSpokenItem } from "../utils/sentences";

const EMBLEM_SRC = "/src/assets/images/golpo_buri_emblem_1796465118387.jpg";

interface ChapterLessonCardProps {
  chapterTitle: string;
  lesson: ChapterLesson | null;
  spokenItems: ExplanationSpokenItem[];
  language: ExplanationLanguage;
  isLoading: boolean;
  error: string | null;
  activeSpokenIndex: number | null;
  isReadingLesson: boolean;
  isPlayingLesson: boolean;
  isLessonSaved: boolean;
  hasNextChapter: boolean;
  isNextChapterLocked?: boolean;
  nextChapterTitle?: string;
  onLanguageChange: (language: ExplanationLanguage) => void;
  onRegenerate: () => void;
  onListenLesson: () => void;
  onPlayLessonSentence: (globalIndex: number) => void;
  onSaveLesson: (content: string) => void;
  onGoNextChapter?: () => void;
  onReadAhead?: () => void;
}

export function ChapterLessonCard({
  chapterTitle,
  lesson,
  spokenItems,
  language,
  isLoading,
  error,
  activeSpokenIndex,
  isReadingLesson,
  isPlayingLesson,
  isLessonSaved,
  hasNextChapter,
  isNextChapterLocked = false,
  nextChapterTitle,
  onLanguageChange,
  onRegenerate,
  onListenLesson,
  onPlayLessonSentence,
  onSaveLesson,
  onGoNextChapter,
  onReadAhead,
}: ChapterLessonCardProps) {
  const [avatarError, setAvatarError] = useState(false);

  const renderSectionSentences = (sectionKey: string, fallbackText: string) => {
    const matching = spokenItems.filter((item) => item.sectionKey === sectionKey);
    if (matching.length === 0) return fallbackText;

    return matching.map((item, idx) => {
      const isHighlighted = isReadingLesson && activeSpokenIndex === item.globalIndex;
      return (
        <span key={item.globalIndex}>
          <span
            onClick={() => onPlayLessonSentence(item.globalIndex)}
            title="Click to listen from this sentence"
            className={`cursor-pointer transition-colors ${
              isHighlighted ? "gb-spoken-active font-medium" : "gb-sentence-hover"
            }`}
          >
            {item.text}
          </span>
          {idx < matching.length - 1 ? " " : ""}
        </span>
      );
    });
  };

  return (
    <section
      aria-label="What We Learned from This Chapter"
      className="mt-10 rounded-2xl border p-6 sm:p-8 transition-colors"
      style={{
        backgroundColor: "var(--gb-accent-soft)",
        borderColor: "var(--gb-border-strong)",
      }}
    >
      {/* Header: Warm Storybook Title + Language Toggle */}
      <div
        className="flex flex-wrap items-start justify-between gap-4 border-b pb-5"
        style={{ borderColor: "var(--gb-border-strong)" }}
      >
        <div className="flex items-start gap-3.5">
          <div
            className="mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border"
            style={{
              borderColor: "var(--gb-border-strong)",
              backgroundColor: "var(--gb-surface)",
            }}
          >
            {!avatarError ? (
              <img
                src={EMBLEM_SRC}
                alt="Golpo Buri storyteller emblem"
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <BookOpen className="h-5 w-5" style={{ color: "var(--gb-accent)" }} />
            )}
          </div>

          <div>
            <p className="text-xs font-medium" style={{ color: "var(--gb-accent)" }}>
              Chapter Reflection · {chapterTitle}
            </p>
            <h2
              className="font-serif-book mt-1 text-xl font-semibold leading-snug sm:text-2xl"
              style={{ color: "var(--gb-ink)", textWrap: "balance" }}
            >
              What We Learned from This Chapter{" "}
              <span className="font-normal opacity-90">(এই অধ্যায় থেকে কী শিখলাম)</span>
            </h2>
          </div>
        </div>

        {/* Language Toggle */}
        <div
          className="inline-flex items-center gap-1 rounded-lg p-1"
          style={{ backgroundColor: "var(--gb-surface)" }}
          role="group"
          aria-label="Chapter lesson language"
        >
          {(
            [
              { id: "bengali", label: "বাংলা" },
              { id: "english", label: "English" },
              { id: "hinglish", label: "Hinglish" },
            ] as const
          ).map((opt) => {
            const active = language === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onLanguageChange(opt.id)}
                className="rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--gb-accent)" : "transparent",
                  color: active ? "var(--gb-accent-ink)" : "var(--gb-ink-muted)",
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--gb-accent)" }} />
          <p className="font-serif-book mt-3 text-base font-medium" style={{ color: "var(--gb-ink)" }}>
            Golpo Buri is gathering the heart of this chapter…
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--gb-ink-secondary)" }}>
            Summarizing key moments and drawing out the lasting lesson for you
          </p>
        </div>
      )}

      {/* Error State */}
      {error && !isLoading && (
        <div
          role="alert"
          className="mt-5 rounded-xl border p-4 text-sm"
          style={{
            backgroundColor: "var(--gb-surface)",
            borderColor: "var(--gb-accent)",
            color: "var(--gb-ink)",
          }}
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={onRegenerate}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--gb-accent)",
              color: "var(--gb-accent-ink)",
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Try Again</span>
          </button>
        </div>
      )}

      {/* Loaded Warm Lesson Summary */}
      {lesson && !isLoading && (
        <div className="mt-6 space-y-6">
          {/* Warm Opening + Listen Aloud & Refresh Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p
              className="font-serif-book text-base italic leading-relaxed"
              style={{ color: "var(--gb-ink-secondary)" }}
            >
              {renderSectionSentences("opening", lesson.warmOpening)}
            </p>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onListenLesson}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                style={{
                  backgroundColor: "var(--gb-accent)",
                  color: "var(--gb-accent-ink)",
                }}
              >
                {isPlayingLesson ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause Lesson Audio</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Listen to Lesson Aloud</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onRegenerate}
                title="Refresh chapter lesson"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                style={{
                  borderColor: "var(--gb-border-strong)",
                  backgroundColor: "var(--gb-surface)",
                  color: "var(--gb-ink-secondary)",
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Short Easy Chapter Summary Points */}
          <div
            className="rounded-xl border p-5"
            style={{
              backgroundColor: "var(--gb-surface)",
              borderColor: "var(--gb-border)",
            }}
          >
            <h3 className="text-xs font-semibold tracking-wide mb-3.5" style={{ color: "var(--gb-ink-muted)" }}>
              Chapter Summary in Easy Points
            </h3>
            <ul className="space-y-3">
              {lesson.summaryPoints.map((point, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums mt-0.5"
                    style={{
                      backgroundColor: "var(--gb-accent-soft)",
                      color: "var(--gb-accent)",
                    }}
                  >
                    {idx + 1}
                  </span>
                  <p
                    className="font-serif-book text-[15.5px] leading-[1.75]"
                    style={{ color: "var(--gb-ink)" }}
                  >
                    {renderSectionSentences(`summary-${idx}`, point)}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          {/* Core Moral / Life Lesson / Key Takeaway Highlight */}
          <div
            className="rounded-xl border p-5 sm:p-6"
            style={{
              backgroundColor: "var(--gb-canvas)",
              borderColor: "var(--gb-border-strong)",
            }}
          >
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wide" style={{ color: "var(--gb-accent)" }}>
              <Heart className="h-3.5 w-3.5" />
              <span>Core Moral &amp; Life Lesson</span>
            </div>
            <h3
              className="font-serif-book mt-2 text-lg font-semibold leading-snug sm:text-xl"
              style={{ color: "var(--gb-ink)" }}
            >
              {renderSectionSentences("lesson-title", lesson.coreLessonTitle)}
            </h3>
            <p
              className="font-serif-book mt-2.5 text-[16px] leading-[1.8]"
              style={{ color: "var(--gb-ink)" }}
            >
              {renderSectionSentences("lesson-body", lesson.coreLesson)}
            </p>

            {/* Gentle Reflection Question */}
            {lesson.reflectionPrompt && (
              <div
                className="mt-4 border-t pt-4"
                style={{ borderColor: "var(--gb-border)" }}
              >
                <p className="text-xs font-medium mb-1" style={{ color: "var(--gb-ink-muted)" }}>
                  A Quiet Thought to Carry With You
                </p>
                <p
                  className="font-serif-book text-sm italic leading-relaxed"
                  style={{ color: "var(--gb-ink-secondary)" }}
                >
                  {renderSectionSentences("reflection", lesson.reflectionPrompt)}
                </p>
              </div>
            )}
          </div>

          {/* Footer Actions: Save Lesson + Next Chapter */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => onSaveLesson(`${lesson.coreLessonTitle}: ${lesson.coreLesson}`)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                borderColor: isLessonSaved ? "var(--gb-success)" : "var(--gb-border-strong)",
                backgroundColor: isLessonSaved ? "var(--gb-success-soft)" : "var(--gb-surface)",
                color: isLessonSaved ? "var(--gb-success)" : "var(--gb-ink)",
              }}
            >
              {isLessonSaved ? (
                <>
                  <BookmarkCheck className="h-4 w-4" />
                  <span>Lesson Saved to Notes</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-4 w-4" />
                  <span>Save Lesson to Notes</span>
                </>
              )}
            </button>

            {hasNextChapter && isNextChapterLocked && onReadAhead ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium" style={{ color: "var(--gb-ink-secondary)" }}>
                  Tomorrow&rsquo;s chapter unlocks next
                </span>
                <button
                  type="button"
                  onClick={onReadAhead}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    borderColor: "var(--gb-border-strong)",
                    backgroundColor: "var(--gb-surface)",
                    color: "var(--gb-ink)",
                  }}
                >
                  <span>Read Ahead Anyway</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              hasNextChapter &&
              onGoNextChapter && (
                <button
                  type="button"
                  onClick={onGoNextChapter}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: "var(--gb-ink)",
                    color: "var(--gb-canvas)",
                  }}
                >
                  <span>Next: {nextChapterTitle || "Next Chapter"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )
            )}
          </div>
        </div>
      )}
    </section>
  );
}
