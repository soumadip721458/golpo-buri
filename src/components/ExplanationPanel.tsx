import { useState } from "react";
import {
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Lightbulb,
  Loader2,
  RefreshCw,
  Volume2,
} from "lucide-react";
import type { ExplanationLanguage, StepExplanation } from "../types/book";
import type { ExplanationSpokenItem } from "../utils/sentences";
import { hasAnyExplanationContent } from "../utils/streamExplanationParser";

const EMBLEM_SRC = "/src/assets/images/golpo_buri_emblem_1796465118387.jpg";

interface ExplanationPanelProps {
  explanation: StepExplanation | null;
  spokenItems: ExplanationSpokenItem[];
  language: ExplanationLanguage;
  isLoading: boolean;
  isStreaming?: boolean;
  error: string | null;
  activeSpokenIndex: number | null;
  isReadingExplanation: boolean;
  isTakeawaySaved: boolean;
  onLanguageChange: (language: ExplanationLanguage) => void;
  onRequestExplain: (forceRefresh?: boolean) => void;
  onPlayExplanationSentence: (globalIndex: number) => void;
  onListenExplanation: () => void;
  onSaveTakeaway: (takeaway: string) => void;
}

export function ExplanationPanel({
  explanation,
  spokenItems,
  language,
  isLoading,
  isStreaming = false,
  error,
  activeSpokenIndex,
  isReadingExplanation,
  isTakeawaySaved,
  onLanguageChange,
  onRequestExplain,
  onPlayExplanationSentence,
  onListenExplanation,
  onSaveTakeaway,
}: ExplanationPanelProps) {
  const [avatarError, setAvatarError] = useState(false);

  const hasContent = hasAnyExplanationContent(explanation);
  const showInitialWaiting = isLoading && !hasContent;

  const activeStreamSection = (() => {
    if (!isStreaming || !explanation) return null;
    if (explanation.takeaway) return "takeaway";
    if (explanation.keyTerms.length > 0) return "terms";
    if (explanation.realLifeExample) return "example";
    if (explanation.steps.length > 0) return "steps";
    if (explanation.summary) return "summary";
    return "greeting";
  })();

  const streamCaret = (
    <span
      className="ml-1 inline-block h-4 w-1.5 align-middle animate-pulse rounded-[2px]"
      style={{ backgroundColor: "var(--gb-accent)" }}
      aria-hidden="true"
    />
  );

  const renderSectionSentences = (sectionKey: string, fallbackText: string) => {
    if (isStreaming) return fallbackText;
    const matching = spokenItems.filter((item) => item.sectionKey === sectionKey);
    if (matching.length === 0) return fallbackText;

    return matching.map((item, idx) => {
      const isHighlighted = isReadingExplanation && activeSpokenIndex === item.globalIndex;
      return (
        <span key={item.globalIndex}>
          <span
            onClick={() => onPlayExplanationSentence(item.globalIndex)}
            title="Click to read from this sentence"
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
      aria-label="Golpo Buri simplified explanation"
      className="mt-10 rounded-2xl border p-6 sm:p-8 transition-colors"
      style={{
        backgroundColor: "var(--gb-surface)",
        borderColor: "var(--gb-border)",
      }}
    >
      {/* Top Bar: Storyteller identity + Language selector */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b"
        style={{ borderColor: "var(--gb-border)" }}
      >
        <div className="flex items-center gap-3.5">
          <div
            className="h-12 w-12 overflow-hidden rounded-full border shrink-0 flex items-center justify-center"
            style={{
              borderColor: "var(--gb-border-strong)",
              backgroundColor: "var(--gb-accent-soft)",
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
            <h2
              className="font-serif-book text-lg font-semibold leading-snug"
              style={{ color: "var(--gb-ink)" }}
            >
              Golpo Buri&rsquo;s Simple Story
            </h2>
            <p className="text-xs" style={{ color: "var(--gb-ink-muted)" }}>
              {isStreaming
                ? "Unfolding this passage live, word by word…"
                : "Step-by-step breakdown with everyday examples"}
            </p>
          </div>
        </div>

        {/* Language Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1 rounded-lg p-1"
            style={{ backgroundColor: "var(--gb-surface-muted)" }}
            role="group"
            aria-label="Explanation language"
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
                    backgroundColor: active ? "var(--gb-surface)" : "transparent",
                    color: active ? "var(--gb-ink)" : "var(--gb-ink-muted)",
                    boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Empty / CTA State */}
      {!hasContent && !isLoading && !error && (
        <div className="py-7 text-center">
          <p
            className="mx-auto max-w-lg text-sm leading-relaxed"
            style={{ color: "var(--gb-ink-secondary)" }}
          >
            Want this passage unfolded gently? Ask Golpo Buri to turn it into simple bullet points
            and a relatable real-life example in{" "}
            <strong style={{ color: "var(--gb-ink)" }}>
              {language === "bengali"
                ? "বাংলা (Bengali)"
                : language === "hinglish"
                  ? "Hinglish"
                  : "English"}
            </strong>
            .
          </p>
          <button
            type="button"
            onClick={() => onRequestExplain(false)}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
            style={{
              backgroundColor: "var(--gb-accent)",
              color: "var(--gb-accent-ink)",
            }}
          >
            <Lightbulb className="h-4 w-4" />
            <span>Explain Simply (Step-by-Step)</span>
          </button>
        </div>
      )}

      {/* Brief Connecting Indicator (disappears as soon as the first word streams in) */}
      {showInitialWaiting && (
        <div className="flex items-center justify-center gap-3 py-7 text-center">
          <Loader2 className="h-4 w-4 animate-spin shrink-0" style={{ color: "var(--gb-accent)" }} />
          <p className="font-serif-book text-sm font-medium" style={{ color: "var(--gb-ink)" }}>
            Golpo Buri is opening her story…
          </p>
        </div>
      )}

      {/* Error State */}
      {error && !isLoading && (
        <div
          role="alert"
          className="mt-5 rounded-xl border p-4 text-sm"
          style={{
            borderColor: "var(--gb-accent)",
            backgroundColor: "var(--gb-accent-soft)",
            color: "var(--gb-ink)",
          }}
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={() => onRequestExplain(true)}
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

      {/* Live Streaming OR Completed Explanation Content */}
      {explanation && hasContent && (
        <div className="mt-6 space-y-6">
          {/* Greeting + Actions */}
          {(explanation.greeting || !isStreaming) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {explanation.greeting ? (
                <p
                  className="font-serif-book text-base italic leading-relaxed"
                  style={{ color: "var(--gb-ink-secondary)" }}
                >
                  {renderSectionSentences("greeting", explanation.greeting)}
                  {activeStreamSection === "greeting" && streamCaret}
                </p>
              ) : (
                <span />
              )}

              {!isStreaming && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onListenExplanation}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                    style={{
                      borderColor: "var(--gb-border-strong)",
                      backgroundColor: "var(--gb-canvas)",
                      color: "var(--gb-ink)",
                    }}
                  >
                    <Volume2 className="h-3.5 w-3.5" style={{ color: "var(--gb-accent)" }} />
                    <span>Listen to Explanation</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestExplain(true)}
                    title="Refresh explanation"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                    style={{
                      borderColor: "var(--gb-border)",
                      color: "var(--gb-ink-muted)",
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Core Summary */}
          {explanation.summary && (
            <div
              className="rounded-xl border p-4 sm:p-5"
              style={{
                backgroundColor: "var(--gb-canvas)",
                borderColor: "var(--gb-border)",
              }}
            >
              <h3 className="text-xs font-semibold tracking-wide mb-2" style={{ color: "var(--gb-accent)" }}>
                In Plain Words
              </h3>
              <p className="font-serif-book text-base leading-[1.75]" style={{ color: "var(--gb-ink)" }}>
                {renderSectionSentences("summary", explanation.summary)}
                {activeStreamSection === "summary" && streamCaret}
              </p>
            </div>
          )}

          {/* Step-by-Step Breakdown */}
          {explanation.steps.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold tracking-wide mb-3.5" style={{ color: "var(--gb-ink-muted)" }}>
                Step-by-Step Breakdown
              </h3>
              <ol className="space-y-4">
                {explanation.steps.map((step, i) => {
                  const isTailStep =
                    activeStreamSection === "steps" && i === explanation.steps.length - 1;
                  const combinedText = step.explanation
                    ? `${step.title}. ${step.explanation}`
                    : step.title;
                  return (
                    <li
                      key={i}
                      className="flex items-start gap-3.5 pb-4 border-b last:border-b-0 last:pb-0"
                      style={{ borderColor: "var(--gb-border)" }}
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums mt-0.5"
                        style={{
                          backgroundColor: "var(--gb-accent-soft)",
                          color: "var(--gb-accent)",
                        }}
                      >
                        {i + 1}
                      </span>
                      <div
                        className="font-serif-book text-[15.5px] leading-[1.75]"
                        style={{ color: "var(--gb-ink)" }}
                      >
                        {isStreaming ? (
                          <>
                            <strong className="font-semibold">{step.title}</strong>
                            {step.explanation ? `: ${step.explanation}` : ""}
                            {isTailStep && streamCaret}
                          </>
                        ) : (
                          renderSectionSentences(`step-${i}`, combinedText)
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {/* Real-Life Relatable Example */}
          {explanation.realLifeExample && (
            <div
              className="rounded-xl border p-5"
              style={{
                backgroundColor: "var(--gb-surface-muted)",
                borderColor: "var(--gb-border)",
              }}
            >
              <h3 className="text-xs font-semibold tracking-wide mb-2" style={{ color: "var(--gb-accent)" }}>
                Everyday Real-Life Example
              </h3>
              <p className="font-serif-book text-[15.5px] leading-[1.78]" style={{ color: "var(--gb-ink)" }}>
                {renderSectionSentences("example", explanation.realLifeExample)}
                {activeStreamSection === "example" && streamCaret}
              </p>
            </div>
          )}

          {/* Key Terms Glossary */}
          {explanation.keyTerms && explanation.keyTerms.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold tracking-wide mb-3" style={{ color: "var(--gb-ink-muted)" }}>
                Tricky Words Made Simple
              </h3>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {explanation.keyTerms.map((kt, idx) => {
                  const isTailTerm =
                    activeStreamSection === "terms" && idx === explanation.keyTerms.length - 1;
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border p-3.5"
                      style={{
                        backgroundColor: "var(--gb-canvas)",
                        borderColor: "var(--gb-border)",
                      }}
                    >
                      <dt className="text-sm font-semibold" style={{ color: "var(--gb-ink)" }}>
                        {kt.term}
                      </dt>
                      {kt.simpleMeaning && (
                        <dd
                          className="mt-1 text-sm leading-relaxed"
                          style={{ color: "var(--gb-ink-secondary)" }}
                        >
                          {kt.simpleMeaning}
                          {isTailTerm && streamCaret}
                        </dd>
                      )}
                    </div>
                  );
                })}
              </dl>
            </div>
          )}

          {/* Takeaway with Save Button */}
          {explanation.takeaway && (
            <div
              className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              style={{
                backgroundColor: "var(--gb-canvas)",
                borderColor: "var(--gb-border-strong)",
              }}
            >
              <div>
                <p className="text-xs font-semibold tracking-wide" style={{ color: "var(--gb-success)" }}>
                  Key Takeaway
                </p>
                <p
                  className="font-serif-book mt-1 text-base font-medium leading-relaxed"
                  style={{ color: "var(--gb-ink)" }}
                >
                  {renderSectionSentences("takeaway", explanation.takeaway)}
                  {activeStreamSection === "takeaway" && streamCaret}
                </p>
              </div>
              {!isStreaming && (
                <button
                  type="button"
                  onClick={() => onSaveTakeaway(explanation.takeaway)}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    borderColor: isTakeawaySaved ? "var(--gb-success)" : "var(--gb-border-strong)",
                    backgroundColor: isTakeawaySaved ? "var(--gb-success-soft)" : "var(--gb-surface)",
                    color: isTakeawaySaved ? "var(--gb-success)" : "var(--gb-ink)",
                  }}
                >
                  {isTakeawaySaved ? (
                    <>
                      <BookmarkCheck className="h-4 w-4" />
                      <span>Saved to Notes</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-4 w-4" />
                      <span>Save Takeaway</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
