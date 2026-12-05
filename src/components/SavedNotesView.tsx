import { useState } from "react";
import { ArrowRight, Bookmark, Trash2 } from "lucide-react";
import type { SavedNote } from "../types/book";

interface SavedNotesViewProps {
  notes: SavedNote[];
  onOpenNoteStep: (bookId: string, stepIndex: number) => void;
  onDeleteNote: (noteId: string) => void;
  onGoLibrary: () => void;
}

export function SavedNotesView({
  notes,
  onOpenNoteStep,
  onDeleteNote,
  onGoLibrary,
}: SavedNotesViewProps) {
  const [filter, setFilter] = useState<"all" | "bookmark" | "takeaway" | "note">("all");

  const filtered = filter === "all" ? notes : notes.filter((n) => n.type === filter);

  return (
    <main className="mx-auto max-w-[1000px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div
        className="flex flex-wrap items-end justify-between gap-4 border-b pb-5"
        style={{ borderColor: "var(--gb-border)" }}
      >
        <div>
          <h1
            className="font-serif-book text-3xl font-semibold tracking-tight"
            style={{ color: "var(--gb-ink)" }}
          >
            Saved Takeaways &amp; Bookmarks
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--gb-ink-muted)" }}>
            Stored privately on this device so you can revisit important ideas anytime.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-lg p-1"
          style={{ backgroundColor: "var(--gb-surface-muted)" }}
          role="group"
          aria-label="Filter saved items"
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "takeaway", label: "Takeaways" },
              { id: "bookmark", label: "Bookmarks" },
              { id: "note", label: "Notes" },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className="rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--gb-surface)" : "transparent",
                  color: active ? "var(--gb-ink)" : "var(--gb-ink-muted)",
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div
          className="mt-10 rounded-2xl border p-10 text-center"
          style={{
            backgroundColor: "var(--gb-surface)",
            borderColor: "var(--gb-border)",
          }}
        >
          <Bookmark className="mx-auto h-8 w-8" style={{ color: "var(--gb-ink-muted)" }} />
          <h2 className="font-serif-book mt-3 text-xl font-semibold" style={{ color: "var(--gb-ink)" }}>
            Nothing saved here yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm" style={{ color: "var(--gb-ink-muted)" }}>
            While reading any step, bookmark a passage, write a personal note, or click Save
            Takeaway inside Golpo Buri&rsquo;s simplified explanation.
          </p>
          <button
            type="button"
            onClick={onGoLibrary}
            className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--gb-accent)",
              color: "var(--gb-accent-ink)",
            }}
          >
            <span>Browse Library</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border p-5 sm:p-6 transition-colors"
              style={{
                backgroundColor: "var(--gb-surface)",
                borderColor: "var(--gb-border)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--gb-ink-muted)" }}>
                <div>
                  <span className="font-medium" style={{ color: "var(--gb-accent)" }}>
                    {item.type === "bookmark"
                      ? "Bookmark"
                      : item.type === "takeaway"
                        ? "Golpo Buri Takeaway"
                        : "Personal Note"}
                  </span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span>{item.bookTitle}</span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span className="tabular-nums">Step {item.stepIndex + 1}</span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenNoteStep(item.bookId, item.stepIndex)}
                    className="inline-flex items-center gap-1 font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--gb-ink)" }}
                  >
                    <span>Jump to Step</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(item.id)}
                    aria-label="Delete saved item"
                    className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="font-serif-book mt-3 text-base leading-relaxed" style={{ color: "var(--gb-ink)" }}>
                {item.content}
              </p>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
