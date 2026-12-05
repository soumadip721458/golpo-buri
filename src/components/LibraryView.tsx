import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Moon,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import type { Book, ExplanationLanguage, ReadingTheme } from "../types/book";
import { getDailySummary } from "../utils/chapters";

const HERO_BANNER_SRC = "/src/assets/images/library_welcome_banner_1796465118277.jpg";

interface LibraryViewProps {
  books: Book[];
  activeBookId: string | null;
  theme: ReadingTheme;
  language: ExplanationLanguage;
  onThemeChange: (theme: ReadingTheme) => void;
  onLanguageChange: (language: ExplanationLanguage) => void;
  onOpenBook: (bookId: string) => void;
  onToggleDailyMode: (bookId: string) => void;
  onDeleteBook: (bookId: string) => void;
  onOpenUpload: () => void;
}

export function LibraryView({
  books,
  activeBookId,
  theme,
  language,
  onThemeChange,
  onLanguageChange,
  onOpenBook,
  onToggleDailyMode,
  onDeleteBook,
  onOpenUpload,
}: LibraryViewProps) {
  const [heroImgError, setHeroImgError] = useState(false);
  const [bookPendingDelete, setBookPendingDelete] = useState<Book | null>(null);

  const activeBook = books.find((b) => b.id === activeBookId) || books[0];

  const confirmDelete = () => {
    if (!bookPendingDelete) return;
    onDeleteBook(bookPendingDelete.id);
    setBookPendingDelete(null);
  };

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Workspace Comfort Strip: Theme & Storyteller Language */}
      <div
        className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b pb-5"
        style={{ borderColor: "var(--gb-border)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium" style={{ color: "var(--gb-ink-muted)" }}>
            Reading Theme
          </span>
          <div
            className="inline-flex items-center gap-1 rounded-lg p-1"
            style={{ backgroundColor: "var(--gb-surface-muted)" }}
            role="group"
            aria-label="Reading theme"
          >
            {(
              [
                { id: "sepia", label: "Warm Sepia" },
                { id: "light", label: "Light" },
                { id: "dark", label: "Dark" },
              ] as const
            ).map((opt) => {
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onThemeChange(opt.id)}
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? "var(--gb-surface)" : "transparent",
                    color: active ? "var(--gb-ink)" : "var(--gb-ink-muted)",
                    boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                  }}
                >
                  {opt.id === "light" && <Sun className="h-3.5 w-3.5" />}
                  {opt.id === "dark" && <Moon className="h-3.5 w-3.5" />}
                  {opt.id === "sepia" && <BookOpen className="h-3.5 w-3.5" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-medium" style={{ color: "var(--gb-ink-muted)" }}>
            Storyteller Language
          </span>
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

      {/* Hero Welcome Split */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-center lg:col-span-6">
          <p className="text-sm font-medium" style={{ color: "var(--gb-accent)" }}>
            Distraction-free reading, one calm chapter a day
          </p>
          <h1
            className="font-serif-book mt-2 text-3xl font-semibold leading-[1.18] tracking-tight sm:text-4xl lg:text-[42px]"
            style={{ color: "var(--gb-ink)", textWrap: "balance" }}
          >
            Every difficult chapter feels lighter when heard like a story.
          </h1>
          <p
            className="mt-4 max-w-xl text-base leading-relaxed"
            style={{ color: "var(--gb-ink-secondary)" }}
          >
            Upload a PDF, EPUB, or TXT book—or paste any chapter. Golpo Buri keeps your books safely
            saved on this device, paces you with Daily 1-Chapter Mode, explains tough concepts in
            Bengali, English, or Hinglish, and reads aloud with live sentence highlighting.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                backgroundColor: "var(--gb-accent)",
                color: "var(--gb-accent-ink)",
              }}
            >
              <Upload className="h-4 w-4" />
              <span>Upload Book or Paste Text</span>
            </button>

            {activeBook && (
              <button
                type="button"
                onClick={() => onOpenBook(activeBook.id)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
                style={{
                  borderColor: "var(--gb-border-strong)",
                  backgroundColor: "var(--gb-surface)",
                  color: "var(--gb-ink)",
                }}
              >
                <span>Continue Reading</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-6">
          <div
            className="h-full min-h-[240px] overflow-hidden rounded-2xl border"
            style={{
              borderColor: "var(--gb-border)",
              backgroundColor: "var(--gb-surface-muted)",
            }}
          >
            {!heroImgError ? (
              <img
                src={HERO_BANNER_SRC}
                alt="Sunlit wooden reading nook with open notebook, stacked books, and a clay cup of tea"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <BookOpen className="h-10 w-10" style={{ color: "var(--gb-accent)" }} />
                <p
                  className="font-serif-book mt-3 text-lg font-medium"
                  style={{ color: "var(--gb-ink)" }}
                >
                  Golpo Buri Reading Nook
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Persistent My Bookshelf Section */}
      <section className="mt-14">
        <div
          className="flex flex-wrap items-end justify-between gap-4 border-b pb-4"
          style={{ borderColor: "var(--gb-border)" }}
        >
          <div>
            <h2
              className="font-serif-book text-2xl font-semibold tracking-tight"
              style={{ color: "var(--gb-ink)" }}
            >
              My Bookshelf
            </h2>
            <p className="mt-1 text-sm" style={{ color: "var(--gb-ink-muted)" }}>
              Books, chapters, progress, and unlocked lessons auto-save locally on your device until
              finished or removed.
            </p>
          </div>
          <span className="text-xs font-medium tabular-nums" style={{ color: "var(--gb-ink-muted)" }}>
            {books.length} {books.length === 1 ? "book" : "books"} saved
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {books.map((book) => {
            const totalSteps = book.steps.length;
            const completedCount = book.completedStepIds.length;
            const progressPct = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;
            const isCurrent = book.id === activeBookId;
            const daily = getDailySummary(book);

            return (
              <article
                key={book.id}
                className="group flex flex-col justify-between rounded-2xl border p-6 transition-colors"
                style={{
                  backgroundColor: "var(--gb-surface)",
                  borderColor: isCurrent ? "var(--gb-accent)" : "var(--gb-border)",
                }}
              >
                <div>
                  {/* Quiet Unboxed Metadata Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-xs leading-relaxed" style={{ color: "var(--gb-ink-muted)" }}>
                      <span>{book.category}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="tabular-nums">
                        {daily.totalChapters} {daily.totalChapters === 1 ? "chapter" : "chapters"}
                      </span>
                      {daily.isBookFinished && (
                        <>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span className="font-medium" style={{ color: "var(--gb-success)" }}>
                            Finished
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setBookPendingDelete(book)}
                      aria-label={`Delete ${book.title}`}
                      title="Delete Book"
                      className="rounded-md p-1.5 opacity-70 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                      style={{ color: "var(--gb-ink-muted)" }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <h3
                    className="font-serif-book mt-2.5 text-xl font-semibold leading-snug"
                    style={{ color: "var(--gb-ink)" }}
                  >
                    {book.title}
                  </h3>
                  <p className="mt-1 text-sm" style={{ color: "var(--gb-ink-muted)" }}>
                    {book.author}
                  </p>

                  {/* Daily 1-Chapter Mode Status Line when active */}
                  {daily.enabled && (
                    <div
                      className="mt-3 rounded-xl border px-3 py-2 text-xs"
                      style={{
                        backgroundColor: "var(--gb-canvas)",
                        borderColor: "var(--gb-border)",
                      }}
                    >
                      <div className="flex items-center gap-1.5 font-medium tabular-nums" style={{ color: "var(--gb-accent)" }}>
                        <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Day {daily.dayNumber}: Chapter {daily.todayChapterNumber} of {daily.totalChapters}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate" style={{ color: "var(--gb-ink-secondary)" }}>
                        {daily.isBookFinished
                          ? "All chapters completed"
                          : daily.isTodayChapterCompleted
                            ? "Today's chapter done · Next chapter unlocks tomorrow"
                            : `Today: ${daily.todayChapterTitle}`}
                      </p>
                    </div>
                  )}

                  <p
                    className="mt-3 line-clamp-2 text-sm leading-relaxed"
                    style={{ color: "var(--gb-ink-secondary)" }}
                  >
                    {book.steps[0]?.text}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t" style={{ borderColor: "var(--gb-border)" }}>
                  <div
                    className="flex items-center justify-between text-xs tabular-nums"
                    style={{ color: "var(--gb-ink-muted)" }}
                  >
                    <span>
                      {daily.completedChapters} of {daily.totalChapters}{" "}
                      {daily.totalChapters === 1 ? "chapter" : "chapters"} done
                    </span>
                    <span>{progressPct}% read</span>
                  </div>

                  <div
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--gb-surface-muted)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${progressPct}%`,
                        backgroundColor: daily.isBookFinished
                          ? "var(--gb-success)"
                          : "var(--gb-accent)",
                      }}
                    />
                  </div>

                  {/* Interactive Daily 1-Chapter Mode Toggle */}
                  <div className="mt-3.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleDailyMode(book.id)}
                      role="switch"
                      aria-checked={daily.enabled}
                      className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
                      style={{
                        color: daily.enabled ? "var(--gb-accent)" : "var(--gb-ink-muted)",
                      }}
                    >
                      <span
                        className="relative inline-flex h-4 w-7 items-center rounded-full transition-colors"
                        style={{
                          backgroundColor: daily.enabled
                            ? "var(--gb-accent)"
                            : "var(--gb-border-strong)",
                        }}
                      >
                        <span
                          className={`inline-block h-3 w-3 rounded-full bg-white transition-transform ${
                            daily.enabled ? "translate-x-3.5" : "translate-x-0.5"
                          }`}
                        />
                      </span>
                      <span>Daily 1-Chapter Mode</span>
                    </button>

                    {daily.isBookFinished && (
                      <span
                        className="inline-flex items-center gap-1 text-xs font-medium"
                        style={{ color: "var(--gb-success)" }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Done</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenBook(book.id)}
                    className="mt-3.5 inline-flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors cursor-pointer"
                    style={{
                      borderColor: "var(--gb-border-strong)",
                      backgroundColor: "var(--gb-canvas)",
                      color: "var(--gb-ink)",
                    }}
                  >
                    <span>
                      {daily.enabled && !daily.isBookFinished
                        ? `Open Today's Chapter`
                        : completedCount > 0 || book.currentStepIndex > 0
                          ? "Continue Reading"
                          : "Open Book"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Safe Delete Book Confirmation Modal */}
      {bookPendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(18, 14, 11, 0.58)" }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-book-title"
          onClick={() => setBookPendingDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-6"
            style={{
              backgroundColor: "var(--gb-surface)",
              borderColor: "var(--gb-border)",
              boxShadow: "var(--gb-shadow)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: "var(--gb-accent-soft)",
                  borderColor: "var(--gb-border)",
                  color: "var(--gb-accent)",
                }}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3
                  id="delete-book-title"
                  className="font-serif-book text-xl font-semibold"
                  style={{ color: "var(--gb-ink)" }}
                >
                  Delete Book from Shelf?
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed" style={{ color: "var(--gb-ink-secondary)" }}>
                  Are you sure you want to delete{" "}
                  <strong style={{ color: "var(--gb-ink)" }}>{bookPendingDelete.title}</strong>?
                  Your reading progress, unlocked chapter lessons, and bookmarks for this book will
                  be permanently removed from this device.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setBookPendingDelete(null)}
                className="min-h-[40px] rounded-lg border px-4 py-2 text-sm font-medium cursor-pointer"
                style={{
                  borderColor: "var(--gb-border-strong)",
                  backgroundColor: "var(--gb-canvas)",
                  color: "var(--gb-ink)",
                }}
              >
                Keep Book
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="min-h-[40px] rounded-lg px-4 py-2 text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--gb-accent)",
                  color: "var(--gb-accent-ink)",
                }}
              >
                Delete Book
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
