import { BookOpen, Plus } from "lucide-react";

export type ActiveView = "library" | "reader" | "notes";

interface HeaderProps {
  activeView: ActiveView;
  hasActiveBook: boolean;
  savedNotesCount: number;
  onNavigate: (view: ActiveView) => void;
  onOpenUpload: () => void;
}

export function Header({
  activeView,
  hasActiveBook,
  savedNotesCount,
  onNavigate,
  onOpenUpload,
}: HeaderProps) {
  return (
    <header
      className="sticky top-0 z-30 border-b transition-colors"
      style={{
        backgroundColor: "var(--gb-surface)",
        borderColor: "var(--gb-border)",
      }}
    >
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-6 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand Zone: Prominent title with cozy storyteller icon & subtle tagline */}
        <button
          type="button"
          onClick={() => onNavigate("library")}
          className="group flex items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 shrink-0"
          style={{ outlineColor: "var(--gb-accent)" }}
        >
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl border transition-transform duration-150 group-hover:scale-[1.03] shrink-0"
            style={{
              backgroundColor: "var(--gb-accent-soft)",
              borderColor: "var(--gb-border)",
              color: "var(--gb-accent)",
            }}
            aria-hidden="true"
          >
            <BookOpen className="h-5 w-5" strokeWidth={1.9} />
          </span>
          <span className="flex flex-col leading-tight">
            <span
              className="font-serif-book text-lg font-semibold tracking-tight whitespace-nowrap sm:text-xl"
              style={{ color: "var(--gb-ink)" }}
            >
              Golpo Buri <span className="font-normal opacity-90">(গল্প বুড়ি)</span>
            </span>
            <span
              className="text-xs whitespace-nowrap"
              style={{ color: "var(--gb-ink-muted)" }}
            >
              Your AI Storyteller &amp; Study Companion
            </span>
          </span>
        </button>

        {/* Navigation Zone */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          <button
            type="button"
            onClick={() => onNavigate("library")}
            className="relative py-1 whitespace-nowrap shrink-0 transition-colors"
            style={{
              color: activeView === "library" ? "var(--gb-ink)" : "var(--gb-ink-muted)",
            }}
          >
            Library
            {activeView === "library" && (
              <span
                className="absolute inset-x-0 -bottom-[15px] h-[2px]"
                style={{ backgroundColor: "var(--gb-accent)" }}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate("reader")}
            disabled={!hasActiveBook}
            className="relative py-1 whitespace-nowrap shrink-0 transition-colors disabled:opacity-40"
            style={{
              color: activeView === "reader" ? "var(--gb-ink)" : "var(--gb-ink-muted)",
            }}
          >
            Reading Room
            {activeView === "reader" && (
              <span
                className="absolute inset-x-0 -bottom-[15px] h-[2px]"
                style={{ backgroundColor: "var(--gb-accent)" }}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate("notes")}
            className="relative py-1 whitespace-nowrap shrink-0 transition-colors"
            style={{
              color: activeView === "notes" ? "var(--gb-ink)" : "var(--gb-ink-muted)",
            }}
          >
            Saved Notes{savedNotesCount > 0 ? ` (${savedNotesCount})` : ""}
            {activeView === "notes" && (
              <span
                className="absolute inset-x-0 -bottom-[15px] h-[2px]"
                style={{ backgroundColor: "var(--gb-accent)" }}
              />
            )}
          </button>
        </nav>

        {/* Primary Action Zone */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            style={{
              backgroundColor: "var(--gb-accent)",
              color: "var(--gb-accent-ink)",
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Add Book</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-around border-t px-2 py-1.5 text-xs font-medium"
        style={{ borderColor: "var(--gb-border)" }}
      >
        {(
          [
            { id: "library", label: "Library" },
            { id: "reader", label: "Reading Room" },
            { id: "notes", label: savedNotesCount > 0 ? `Saved (${savedNotesCount})` : "Saved Notes" },
          ] as const
        ).map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              disabled={item.id === "reader" && !hasActiveBook}
              className="px-3 py-1.5 rounded-md whitespace-nowrap transition-colors disabled:opacity-40"
              style={{
                color: isActive ? "var(--gb-accent)" : "var(--gb-ink-muted)",
                backgroundColor: isActive ? "var(--gb-accent-soft)" : "transparent",
              }}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
