import React, { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Circle,
  ListOrdered,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type { Book, ChatMessage, ExplanationLanguage, SavedNote } from "../types/book";
import { getChapterIndexForStep, getDailySummary } from "../utils/chapters";

const EMBLEM_SRC = "/src/assets/images/golpo_buri_emblem_1796465118387.jpg";

export type SidebarTab = "chat" | "steps" | "saved";

interface StudySidebarProps {
  book: Book;
  currentStepIndex: number;
  language: ExplanationLanguage;
  activeTab: SidebarTab;
  isOpenMobile: boolean;
  messages: ChatMessage[];
  savedNotes: SavedNote[];
  isChatLoading: boolean;
  chatError: string | null;
  onTabChange: (tab: SidebarTab) => void;
  onCloseMobile: () => void;
  onSelectStep: (index: number) => void;
  onReadAheadToChapter: (chapterIndex: number, stepIndex: number) => void;
  onSendMessage: (message: string) => void;
  onAddPersonalNote: (content: string) => void;
  onDeleteNote: (noteId: string) => void;
}

const STARTER_PROMPTS: Record<ExplanationLanguage, string[]> = {
  bengali: [
    "আরেকটি সহজ বাস্তব উদাহরণ দাও তো?",
    "এই অংশ থেকে ২টি ছোট প্রশ্ন করো",
    "সবচেয়ে কঠিন কথাটা আরও সহজে বোঝাও",
  ],
  english: [
    "Give me another everyday example",
    "Quiz me with 2 quick questions",
    "What is the most important idea here?",
  ],
  hinglish: [
    "Ek aur real-life example do na",
    "Is part se 2 chhote questions puchho",
    "Iska main matlab ek line mein batao",
  ],
};

export function StudySidebar({
  book,
  currentStepIndex,
  language,
  activeTab,
  isOpenMobile,
  messages,
  savedNotes,
  isChatLoading,
  chatError,
  onTabChange,
  onCloseMobile,
  onSelectStep,
  onReadAheadToChapter,
  onSendMessage,
  onAddPersonalNote,
  onDeleteNote,
}: StudySidebarProps) {
  const [inputValue, setInputValue] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [avatarError, setAvatarError] = useState(false);
  const [lockedPromptStep, setLockedPromptStep] = useState<{
    chapterIndex: number;
    stepIndex: number;
    chapterTitle: string;
  } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const currentStep = book.steps[currentStepIndex];
  const dailySummary = getDailySummary(book);
  const bookNotes = savedNotes.filter((n) => n.bookId === book.id);
  const bookmarkedStepIds = new Set(
    bookNotes.filter((n) => n.type === "bookmark").map((n) => n.stepId)
  );

  useEffect(() => {
    if (activeTab === "chat") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, isChatLoading, activeTab]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || isChatLoading) return;
    onSendMessage(trimmed);
    setInputValue("");
  };

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    onAddPersonalNote(trimmed);
    setNoteInput("");
  };

  const sidebarBody = (
    <div
      className="flex h-full flex-col border-l"
      style={{
        backgroundColor: "var(--gb-surface)",
        borderColor: "var(--gb-border)",
      }}
    >
      {/* Top Tabs */}
      <div
        className="flex items-center justify-between gap-2 border-b px-3 py-2.5"
        style={{ borderColor: "var(--gb-border)" }}
      >
        <div
          className="grid flex-1 grid-cols-3 gap-1 rounded-lg p-1"
          style={{ backgroundColor: "var(--gb-surface-muted)" }}
        >
          {(
            [
              { id: "chat", label: "Ask Buri", icon: MessageCircle },
              { id: "steps", label: "Steps", icon: ListOrdered },
              { id: "saved", label: `Saved${bookNotes.length > 0 ? ` (${bookNotes.length})` : ""}`, icon: Bookmark },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className="flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--gb-surface)" : "transparent",
                  color: active ? "var(--gb-ink)" : "var(--gb-ink-muted)",
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                }}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="flex h-8 w-8 items-center justify-center rounded-lg xl:hidden cursor-pointer"
          style={{ color: "var(--gb-ink-muted)" }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* TAB 1: Ask Golpo Buri Doubt-Solving Chat */}
      {activeTab === "chat" && (
        <div className="flex flex-1 flex-col min-h-0">
          {/* Context Header */}
          <div
            className="flex items-center gap-3 border-b px-4 py-3"
            style={{
              backgroundColor: "var(--gb-canvas)",
              borderColor: "var(--gb-border)",
            }}
          >
            <div
              className="h-9 w-9 overflow-hidden rounded-full border shrink-0 flex items-center justify-center"
              style={{
                borderColor: "var(--gb-border-strong)",
                backgroundColor: "var(--gb-accent-soft)",
              }}
            >
              {!avatarError ? (
                <img
                  src={EMBLEM_SRC}
                  alt="Golpo Buri"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <BookOpen className="h-4 w-4" style={{ color: "var(--gb-accent)" }} />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate" style={{ color: "var(--gb-ink)" }}>
                Ask Golpo Buri
              </p>
              <p className="text-xs truncate" style={{ color: "var(--gb-ink-muted)" }}>
                Step {currentStepIndex + 1}: {currentStep?.title}
              </p>
            </div>
          </div>

          {/* Messages List */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
            {messages.length === 0 ? (
              <div className="space-y-4 pt-2">
                <p className="font-serif-book text-sm leading-relaxed" style={{ color: "var(--gb-ink-secondary)" }}>
                  {language === "bengali"
                    ? "কোনো লাইন বুঝতে অসুবিধা হচ্ছে? নিঃসংকোচে জিজ্ঞেস করো—আমি সহজ করে গল্পের মতো বুঝিয়ে দিচ্ছি।"
                    : language === "hinglish"
                      ? "Koi bhi line ya concept thoda confusing lag raha hai? Bindaas puchho—main bilkul simple bhasha mein samjha dungi."
                      : "Stuck on a sentence or curious about an idea on this page? Ask anything—I am right here beside you."}
                </p>

                <div className="space-y-2">
                  <p className="text-xs font-medium" style={{ color: "var(--gb-ink-muted)" }}>
                    Try asking
                  </p>
                  {STARTER_PROMPTS[language].map((prompt, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => onSendMessage(prompt)}
                      className="block w-full rounded-xl border px-3.5 py-2.5 text-left text-xs leading-relaxed transition-colors cursor-pointer"
                      style={{
                        borderColor: "var(--gb-border)",
                        backgroundColor: "var(--gb-canvas)",
                        color: "var(--gb-ink)",
                      }}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className="max-w-[90%] rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap"
                      style={{
                        backgroundColor: isUser ? "var(--gb-accent)" : "var(--gb-canvas)",
                        borderColor: isUser ? "var(--gb-accent)" : "var(--gb-border)",
                        color: isUser ? "var(--gb-accent-ink)" : "var(--gb-ink)",
                      }}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })
            )}

            {isChatLoading && (
              <div className="flex items-center gap-2 text-xs" style={{ color: "var(--gb-ink-muted)" }}>
                <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: "var(--gb-accent)" }} />
                <span>Golpo Buri is thinking…</span>
              </div>
            )}

            {chatError && (
              <p
                role="alert"
                className="rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: "var(--gb-accent)",
                  backgroundColor: "var(--gb-accent-soft)",
                  color: "var(--gb-ink)",
                }}
              >
                {chatError}
              </p>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Chat Input */}
          <form
            onSubmit={handleChatSubmit}
            className="border-t p-3"
            style={{ borderColor: "var(--gb-border)" }}
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={
                  language === "bengali"
                    ? "তোমার প্রশ্ন এখানে লেখো…"
                    : language === "hinglish"
                      ? "Apna doubt yahan likho…"
                      : "Ask a doubt about this page…"
                }
                className="min-h-[40px] flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--gb-canvas)",
                  borderColor: "var(--gb-border)",
                  color: "var(--gb-ink)",
                }}
              />
              <button
                type="submit"
                disabled={!inputValue.trim() || isChatLoading}
                aria-label="Send question"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: "var(--gb-accent)",
                  color: "var(--gb-accent-ink)",
                }}
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: Sequential Steps Outline */}
      {activeTab === "steps" && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {dailySummary.enabled && (
            <div
              className="rounded-xl border px-3 py-2.5 text-xs"
              style={{
                backgroundColor: "var(--gb-canvas)",
                borderColor: "var(--gb-border)",
              }}
            >
              <p className="font-semibold tabular-nums" style={{ color: "var(--gb-accent)" }}>
                Day {dailySummary.dayNumber}: Chapter {dailySummary.todayChapterNumber} of{" "}
                {dailySummary.totalChapters}
              </p>
              <p className="mt-0.5" style={{ color: "var(--gb-ink-muted)" }}>
                {dailySummary.unlockedChapters} of {dailySummary.totalChapters} chapters unlocked
              </p>
            </div>
          )}

          {lockedPromptStep && (
            <div
              className="rounded-xl border p-3 text-xs space-y-2"
              style={{
                backgroundColor: "var(--gb-accent-soft)",
                borderColor: "var(--gb-accent)",
              }}
            >
              <p className="font-medium" style={{ color: "var(--gb-ink)" }}>
                &ldquo;{lockedPromptStep.chapterTitle}&rdquo; is scheduled for a future day.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onReadAheadToChapter(lockedPromptStep.chapterIndex, lockedPromptStep.stepIndex);
                    setLockedPromptStep(null);
                    onCloseMobile();
                  }}
                  className="rounded-lg px-3 py-1.5 font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--gb-accent)",
                    color: "var(--gb-accent-ink)",
                  }}
                >
                  Read Ahead Anyway
                </button>
                <button
                  type="button"
                  onClick={() => setLockedPromptStep(null)}
                  className="px-2 py-1.5 font-medium cursor-pointer"
                  style={{ color: "var(--gb-ink-secondary)" }}
                >
                  Wait for Tomorrow
                </button>
              </div>
            </div>
          )}

          {book.steps.map((step, idx) => {
            const isCurrent = idx === currentStepIndex;
            const isCompleted = book.completedStepIds.includes(step.id);
            const isBookmarked = bookmarkedStepIds.has(step.id);
            const stepChapterIdx = getChapterIndexForStep(book, idx);
            const isLocked =
              dailySummary.enabled && stepChapterIdx >= dailySummary.unlockedChapters;

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => {
                  if (isLocked) {
                    setLockedPromptStep({
                      chapterIndex: stepChapterIdx,
                      stepIndex: idx,
                      chapterTitle: step.chapterTitle,
                    });
                    return;
                  }
                  setLockedPromptStep(null);
                  onSelectStep(idx);
                  onCloseMobile();
                }}
                className="flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: isCurrent ? "var(--gb-accent-soft)" : "var(--gb-canvas)",
                  borderColor: isCurrent ? "var(--gb-accent)" : "var(--gb-border)",
                  opacity: isLocked ? 0.68 : 1,
                }}
              >
                <span className="mt-0.5 shrink-0">
                  {isLocked ? (
                    <Lock className="h-4 w-4" style={{ color: "var(--gb-ink-muted)" }} />
                  ) : isCompleted ? (
                    <CheckCircle2 className="h-4 w-4" style={{ color: "var(--gb-success)" }} />
                  ) : (
                    <Circle className="h-4 w-4" style={{ color: "var(--gb-ink-muted)" }} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div
                    className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
                    style={{ color: "var(--gb-ink-muted)" }}
                  >
                    <span className="truncate">
                      Step {idx + 1} · {step.chapterTitle}
                    </span>
                    {isLocked ? (
                      <span className="shrink-0 font-medium">
                        {stepChapterIdx === dailySummary.unlockedChapters
                          ? "Tomorrow"
                          : `Day ${stepChapterIdx + 1}`}
                      </span>
                    ) : (
                      isBookmarked && (
                        <Bookmark
                          className="h-3 w-3 shrink-0 fill-current"
                          style={{ color: "var(--gb-accent)" }}
                        />
                      )
                    )}
                  </div>
                  <p
                    className="mt-0.5 text-sm font-medium leading-snug line-clamp-2"
                    style={{ color: "var(--gb-ink)" }}
                  >
                    {step.title}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 3: Saved Bookmarks, Takeaways & Personal Notes */}
      {activeTab === "saved" && (
        <div className="flex flex-1 flex-col min-h-0">
          <form
            onSubmit={handleNoteSubmit}
            className="border-b p-3 space-y-2"
            style={{ borderColor: "var(--gb-border)" }}
          >
            <label className="block text-xs font-medium" style={{ color: "var(--gb-ink-muted)" }}>
              Jot a quick note for Step {currentStepIndex + 1}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Write a key point to remember…"
                className="min-h-[38px] flex-1 rounded-lg border px-3 py-1.5 text-xs focus:outline-none"
                style={{
                  backgroundColor: "var(--gb-canvas)",
                  borderColor: "var(--gb-border)",
                  color: "var(--gb-ink)",
                }}
              />
              <button
                type="submit"
                disabled={!noteInput.trim()}
                aria-label="Add note"
                className="inline-flex h-[38px] items-center gap-1 rounded-lg px-3 text-xs font-medium disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: "var(--gb-accent)",
                  color: "var(--gb-accent-ink)",
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </div>
          </form>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {bookNotes.length === 0 ? (
              <p className="py-8 text-center text-xs leading-relaxed" style={{ color: "var(--gb-ink-muted)" }}>
                No saved bookmarks or takeaways for this book yet. Bookmark a step or save Golpo
                Buri&rsquo;s takeaway to collect them here.
              </p>
            ) : (
              bookNotes.map((note) => (
                <div
                  key={note.id}
                  className="rounded-xl border p-3"
                  style={{
                    backgroundColor: "var(--gb-canvas)",
                    borderColor: "var(--gb-border)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: "var(--gb-ink-muted)" }}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectStep(note.stepIndex);
                        onCloseMobile();
                      }}
                      className="font-medium hover:underline truncate cursor-pointer"
                      style={{ color: "var(--gb-accent)" }}
                    >
                      {note.type === "bookmark"
                        ? "Bookmark"
                        : note.type === "takeaway"
                          ? "Takeaway"
                          : "Study Note"}{" "}
                      · Step {note.stepIndex + 1}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(note.id)}
                      aria-label="Delete saved item"
                      className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--gb-ink)" }}>
                    {note.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop persistent right sidebar */}
      <aside className="hidden xl:block w-[360px] shrink-0 sticky top-[65px] h-[calc(100vh-140px)]">
        {sidebarBody}
      </aside>

      {/* Mobile / Tablet slide-over drawer */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 flex justify-end xl:hidden"
          style={{ backgroundColor: "rgba(18, 14, 11, 0.45)" }}
          onClick={onCloseMobile}
        >
          <div
            className="h-full w-full max-w-[360px]"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarBody}
          </div>
        </div>
      )}
    </>
  );
}
