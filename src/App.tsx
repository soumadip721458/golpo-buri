import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  Book,
  ChapterLesson,
  ChatMessage,
  ExplanationLanguage,
  PlaybackSpeed,
  ReadingTheme,
  SavedNote,
  StepExplanation,
} from "./types/book";
import { SAMPLE_BOOKS } from "./data/sampleBooks";
import { idbGet, idbSet } from "./utils/bookStorage";
import {
  createInitialDailyConfig,
  getBookChapters,
  getChapterIndexForStep,
  getLocalDateKey,
  syncBookDailyProgress,
} from "./utils/chapters";
import {
  hasAnyExplanationContent,
  parseStreamingExplanation,
} from "./utils/streamExplanationParser";
import { Header, type ActiveView } from "./components/Header";
import { LibraryView } from "./components/LibraryView";
import { ReaderView } from "./components/ReaderView";
import { SavedNotesView } from "./components/SavedNotesView";
import { UploadBookModal } from "./components/UploadBookModal";

const STORAGE_KEYS = {
  books: "golpo_buri_books_v1",
  theme: "golpo_buri_theme_v1",
  language: "golpo_buri_lang_v1",
  fontSize: "golpo_buri_font_v1",
  explanations: "golpo_buri_explanations_v1",
  chapterLessons: "golpo_buri_chapter_lessons_v1",
  notes: "golpo_buri_notes_v1",
  chats: "golpo_buri_chats_v1",
};

function loadPref<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function savePref(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore preference storage errors
  }
}

export default function App() {
  const [books, setBooks] = useState<Book[]>(SAMPLE_BOOKS);
  const [isHydrated, setIsHydrated] = useState(false);

  const [activeView, setActiveView] = useState<ActiveView>("library");
  const [activeBookId, setActiveBookId] = useState<string | null>(SAMPLE_BOOKS[0]?.id || null);

  const [theme, setTheme] = useState<ReadingTheme>(() =>
    loadPref<ReadingTheme>(STORAGE_KEYS.theme, "sepia")
  );
  const [language, setLanguage] = useState<ExplanationLanguage>(() =>
    loadPref<ExplanationLanguage>(STORAGE_KEYS.language, "bengali")
  );
  const [fontSize, setFontSize] = useState<number>(() =>
    loadPref<number>(STORAGE_KEYS.fontSize, 18)
  );
  const [speed, setSpeed] = useState<PlaybackSpeed>(0.95);

  // Cached explanations keyed by `${bookId}::${stepId}::${language}`
  const [explanationsMap, setExplanationsMap] = useState<Record<string, StepExplanation>>({});
  const [streamingExplanation, setStreamingExplanation] = useState<{
    key: string;
    explanation: StepExplanation;
  } | null>(null);
  const [isExplainLoading, setIsExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const explainAbortRef = useRef<AbortController | null>(null);

  // Cached chapter lessons keyed by `${bookId}::${chapterTitle}::${language}`
  const [chapterLessonsMap, setChapterLessonsMap] = useState<Record<string, ChapterLesson>>({});
  const [isChapterLessonLoading, setIsChapterLessonLoading] = useState(false);
  const [chapterLessonError, setChapterLessonError] = useState<string | null>(null);

  // Saved bookmarks, takeaways, and personal notes
  const [savedNotes, setSavedNotes] = useState<SavedNote[]>([]);

  // Per-book chat history keyed by bookId
  const [chatMap, setChatMap] = useState<Record<string, ChatMessage[]>>({});
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [isUploadOpen, setIsUploadOpen] = useState(false);

  // Hydrate full library, unlocked lessons, notes, and chat safely from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const [storedBooks, storedExplanations, storedLessons, storedNotes, storedChats] =
        await Promise.all([
          idbGet<Book[]>(STORAGE_KEYS.books, []),
          idbGet<Record<string, StepExplanation>>(STORAGE_KEYS.explanations, {}),
          idbGet<Record<string, ChapterLesson>>(STORAGE_KEYS.chapterLessons, {}),
          idbGet<SavedNote[]>(STORAGE_KEYS.notes, []),
          idbGet<Record<string, ChatMessage[]>>(STORAGE_KEYS.chats, {}),
        ]);

      if (cancelled) return;

      const initialBooks = (storedBooks.length > 0 ? storedBooks : SAMPLE_BOOKS).map((b) =>
        syncBookDailyProgress(b)
      );
      setBooks(initialBooks);
      setActiveBookId((prev) =>
        prev && initialBooks.some((b) => b.id === prev) ? prev : initialBooks[0]?.id || null
      );
      setExplanationsMap(storedExplanations);
      setChapterLessonsMap(storedLessons);
      setSavedNotes(storedNotes);
      setChatMap(storedChats);
      setIsHydrated(true);
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync theme attribute and `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    savePref(STORAGE_KEYS.theme, theme);
  }, [theme]);

  useEffect(() => savePref(STORAGE_KEYS.language, language), [language]);
  useEffect(() => savePref(STORAGE_KEYS.fontSize, fontSize), [fontSize]);

  // Auto-save heavy book content, unlocked lessons, notes, and chats to IndexedDB once hydrated
  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.books, books);
  }, [books, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.explanations, explanationsMap);
  }, [explanationsMap, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.chapterLessons, chapterLessonsMap);
  }, [chapterLessonsMap, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.notes, savedNotes);
  }, [savedNotes, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.chats, chatMap);
  }, [chatMap, isHydrated]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === activeBookId) || books[0] || null,
    [books, activeBookId]
  );

  const activeStep = activeBook
    ? activeBook.steps[
        Math.max(0, Math.min(activeBook.currentStepIndex, activeBook.steps.length - 1))
      ]
    : null;

  const activeExplanationKey =
    activeBook && activeStep ? `${activeBook.id}::${activeStep.id}::${language}` : "";
  const isExplainStreaming = Boolean(
    isExplainLoading && streamingExplanation && streamingExplanation.key === activeExplanationKey
  );
  const activeExplanation =
    streamingExplanation && streamingExplanation.key === activeExplanationKey
      ? streamingExplanation.explanation
      : activeExplanationKey
        ? explanationsMap[activeExplanationKey] || null
        : null;

  const activeChapterLessonKey =
    activeBook && activeStep ? `${activeBook.id}::${activeStep.chapterTitle}::${language}` : "";
  const activeChapterLesson = activeChapterLessonKey
    ? chapterLessonsMap[activeChapterLessonKey] || null
    : null;

  const handleOpenBook = useCallback((bookId: string, stepIdx?: number) => {
    setActiveBookId(bookId);
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        // Check if a new calendar day arrived to unlock Today's Chapter automatically
        const synced = syncBookDailyProgress(b);
        if (typeof stepIdx === "number") {
          return {
            ...synced,
            currentStepIndex: Math.max(0, Math.min(stepIdx, synced.steps.length - 1)),
          };
        }
        return synced;
      })
    );
    setExplainError(null);
    setChapterLessonError(null);
    setChatError(null);
    setActiveView("reader");
  }, []);

  const handleBookCreated = useCallback((newBook: Book) => {
    setBooks((prev) => [newBook, ...prev]);
    setActiveBookId(newBook.id);
    setExplainError(null);
    setChapterLessonError(null);
    setChatError(null);
    setActiveView("reader");
  }, []);

  const handleDeleteBook = useCallback(
    (bookId: string) => {
      setBooks((prev) => {
        const remaining = prev.filter((b) => b.id !== bookId);
        if (activeBookId === bookId) {
          setActiveBookId(remaining[0]?.id || null);
          if (activeView === "reader") {
            setActiveView("library");
          }
        }
        return remaining;
      });
      setSavedNotes((prev) => prev.filter((n) => n.bookId !== bookId));
      setExplanationsMap((prev) => {
        const next: Record<string, StepExplanation> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (!k.startsWith(`${bookId}::`)) next[k] = v;
        }
        return next;
      });
      setChapterLessonsMap((prev) => {
        const next: Record<string, ChapterLesson> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (!k.startsWith(`${bookId}::`)) next[k] = v;
        }
        return next;
      });
      setChatMap((prev) => {
        const next = { ...prev };
        delete next[bookId];
        return next;
      });
    },
    [activeBookId, activeView]
  );

  const handleToggleDailyMode = useCallback((bookId: string) => {
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        const currentlyEnabled = Boolean(b.dailyMode?.enabled);
        if (currentlyEnabled) {
          return {
            ...b,
            dailyMode: {
              ...b.dailyMode!,
              enabled: false,
            },
          };
        }
        const currentChapterIdx = getChapterIndexForStep(b, b.currentStepIndex);
        const existingConfig = b.dailyMode;
        const today = getLocalDateKey();
        if (existingConfig) {
          return {
            ...b,
            dailyMode: {
              ...existingConfig,
              enabled: true,
              unlockedChapterCount: Math.max(
                existingConfig.unlockedChapterCount,
                currentChapterIdx + 1
              ),
              lastUnlockDate: today,
            },
          };
        }
        return {
          ...b,
          dailyMode: createInitialDailyConfig(true, currentChapterIdx + 1),
        };
      })
    );
  }, []);

  const handleReadAheadToChapter = useCallback(
    (chapterIndex: number, targetStepIndex: number) => {
      if (!activeBook) return;
      const today = getLocalDateKey();
      setExplainError(null);
      setChapterLessonError(null);
      setBooks((prev) =>
        prev.map((b) => {
          if (b.id !== activeBook.id) return b;
          const totalChapters = getBookChapters(b).length;
          const desiredUnlocked = Math.min(totalChapters, chapterIndex + 1);
          const nextDaily = b.dailyMode
            ? {
                ...b.dailyMode,
                unlockedChapterCount: Math.max(b.dailyMode.unlockedChapterCount, desiredUnlocked),
                lastUnlockDate: today,
              }
            : undefined;
          return {
            ...b,
            currentStepIndex: Math.max(0, Math.min(targetStepIndex, b.steps.length - 1)),
            dailyMode: nextDaily,
          };
        })
      );
    },
    [activeBook]
  );

  const handleStepChange = useCallback(
    (nextIndex: number) => {
      if (!activeBook) return;
      explainAbortRef.current?.abort();
      setStreamingExplanation(null);
      setIsExplainLoading(false);
      setExplainError(null);
      setChapterLessonError(null);
      setBooks((prev) =>
        prev.map((b) =>
          b.id === activeBook.id
            ? { ...b, currentStepIndex: Math.max(0, Math.min(nextIndex, b.steps.length - 1)) }
            : b
        )
      );
    },
    [activeBook]
  );

  const handleToggleStepComplete = useCallback(
    (stepId: string, forceComplete?: boolean) => {
      if (!activeBook) return;
      setBooks((prev) =>
        prev.map((b) => {
          if (b.id !== activeBook.id) return b;
          const exists = b.completedStepIds.includes(stepId);
          if (forceComplete) {
            return exists ? b : { ...b, completedStepIds: [...b.completedStepIds, stepId] };
          }
          return {
            ...b,
            completedStepIds: exists
              ? b.completedStepIds.filter((id) => id !== stepId)
              : [...b.completedStepIds, stepId],
          };
        })
      );
    },
    [activeBook]
  );

  const handleCompleteChapter = useCallback(
    (chapterIndex: number, stepIds: string[]) => {
      if (!activeBook) return;
      setBooks((prev) =>
        prev.map((b) => {
          if (b.id !== activeBook.id) return b;
          const mergedSteps = Array.from(new Set([...b.completedStepIds, ...stepIds]));
          const nextDaily = b.dailyMode
            ? {
                ...b.dailyMode,
                completedChapterIndices: Array.from(
                  new Set([...b.dailyMode.completedChapterIndices, chapterIndex])
                ),
              }
            : undefined;
          return {
            ...b,
            completedStepIds: mergedSteps,
            dailyMode: nextDaily,
          };
        })
      );
    },
    [activeBook]
  );

  const handleToggleBookmark = useCallback(() => {
    if (!activeBook || !activeStep) return;
    setSavedNotes((prev) => {
      const existing = prev.find(
        (n) => n.bookId === activeBook.id && n.stepId === activeStep.id && n.type === "bookmark"
      );
      if (existing) {
        return prev.filter((n) => n.id !== existing.id);
      }
      const snippet =
        activeStep.text.length > 160
          ? `${activeStep.text.slice(0, 157).trim()}…`
          : activeStep.text;
      const newBookmark: SavedNote = {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        bookId: activeBook.id,
        bookTitle: activeBook.title,
        stepId: activeStep.id,
        stepIndex: activeStep.index,
        stepTitle: activeStep.title,
        type: "bookmark",
        content: snippet,
        createdAt: Date.now(),
      };
      return [newBookmark, ...prev];
    });
  }, [activeBook, activeStep]);

  const handleSaveTakeaway = useCallback(
    (takeaway: string) => {
      if (!activeBook || !activeStep || !takeaway.trim()) return;
      setSavedNotes((prev) => {
        const alreadySaved = prev.some(
          (n) =>
            n.bookId === activeBook.id &&
            n.stepId === activeStep.id &&
            n.type === "takeaway" &&
            n.content === takeaway
        );
        if (alreadySaved) return prev;
        const note: SavedNote = {
          id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          bookId: activeBook.id,
          bookTitle: activeBook.title,
          stepId: activeStep.id,
          stepIndex: activeStep.index,
          stepTitle: activeStep.title,
          type: "takeaway",
          content: takeaway,
          createdAt: Date.now(),
        };
        return [note, ...prev];
      });
    },
    [activeBook, activeStep]
  );

  const handleAddPersonalNote = useCallback(
    (content: string) => {
      if (!activeBook || !activeStep || !content.trim()) return;
      const note: SavedNote = {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        bookId: activeBook.id,
        bookTitle: activeBook.title,
        stepId: activeStep.id,
        stepIndex: activeStep.index,
        stepTitle: activeStep.title,
        type: "note",
        content: content.trim(),
        createdAt: Date.now(),
      };
      setSavedNotes((prev) => [note, ...prev]);
    },
    [activeBook, activeStep]
  );

  const handleDeleteNote = useCallback((noteId: string) => {
    setSavedNotes((prev) => prev.filter((n) => n.id !== noteId));
  }, []);

  const handleRequestExplain = useCallback(
    async (forceRefresh = false, overrideLang?: ExplanationLanguage) => {
      if (!activeBook || !activeStep) return;
      const targetLang = overrideLang || language;
      const cacheKey = `${activeBook.id}::${activeStep.id}::${targetLang}`;

      if (!forceRefresh && explanationsMap[cacheKey]) {
        setExplainError(null);
        return;
      }

      explainAbortRef.current?.abort();
      const controller = new AbortController();
      explainAbortRef.current = controller;

      setIsExplainLoading(true);
      setExplainError(null);
      setStreamingExplanation(null);

      const requestBody = JSON.stringify({
        bookTitle: activeBook.title,
        chapterTitle: `${activeStep.chapterTitle} — ${activeStep.title}`,
        stepText: activeStep.text,
        language: targetLang,
      });

      try {
        const res = await fetch("/api/explain-stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: requestBody,
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          // Graceful fallback to standard JSON endpoint if streaming is unavailable
          const fallbackRes = await fetch("/api/explain", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: requestBody,
            signal: controller.signal,
          });
          const data = (await fallbackRes.json().catch(() => ({}))) as {
            explanation?: Omit<StepExplanation, "language" | "generatedAt">;
            language?: ExplanationLanguage;
            error?: string;
          };
          if (!fallbackRes.ok || !data.explanation) {
            throw new Error(data.error || "Could not get Golpo Buri's explanation right now.");
          }
          const fullExplanation: StepExplanation = {
            ...data.explanation,
            language: data.language || targetLang,
            generatedAt: Date.now(),
          };
          setExplanationsMap((prev) => ({ ...prev, [cacheKey]: fullExplanation }));
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let sseBuffer = "";
        let accumulatedText = "";
        let finalLang: ExplanationLanguage = targetLang;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (controller.signal.aborted) return;

          sseBuffer += decoder.decode(value, { stream: true });
          const events = sseBuffer.split("\n\n");
          sseBuffer = events.pop() || "";

          for (const rawEvent of events) {
            const dataLine = rawEvent
              .split("\n")
              .find((l) => l.startsWith("data:"));
            if (!dataLine) continue;

            const jsonPayload = dataLine.slice(5).trim();
            if (!jsonPayload) continue;

            let parsedEvent: { chunk?: string; done?: boolean; language?: ExplanationLanguage; error?: string };
            try {
              parsedEvent = JSON.parse(jsonPayload) as {
                chunk?: string;
                done?: boolean;
                language?: ExplanationLanguage;
                error?: string;
              };
            } catch {
              continue;
            }

            if (parsedEvent.error) {
              throw new Error(parsedEvent.error);
            }

            if (parsedEvent.chunk) {
              accumulatedText += parsedEvent.chunk;
              const liveParsed = parseStreamingExplanation(accumulatedText, targetLang);
              setStreamingExplanation({ key: cacheKey, explanation: liveParsed });
            }

            if (parsedEvent.done && parsedEvent.language) {
              finalLang = parsedEvent.language;
            }
          }
        }

        if (controller.signal.aborted) return;

        const finalParsed = parseStreamingExplanation(accumulatedText, finalLang);
        if (!hasAnyExplanationContent(finalParsed)) {
          throw new Error("Golpo Buri returned an empty explanation. Please try again.");
        }

        setExplanationsMap((prev) => ({
          ...prev,
          [cacheKey]: {
            ...finalParsed,
            generatedAt: Date.now(),
          },
        }));
        setStreamingExplanation(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        setStreamingExplanation(null);
        setExplainError(
          err instanceof Error ? err.message : "Failed to reach Golpo Buri. Please try again."
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsExplainLoading(false);
        }
      }
    },
    [activeBook, activeStep, explanationsMap, language]
  );

  const handleRequestChapterLesson = useCallback(
    async (
      chapterTitle: string,
      chapterText: string,
      forceRefresh = false,
      overrideLang?: ExplanationLanguage
    ) => {
      if (!activeBook || !chapterText.trim()) return;
      const targetLang = overrideLang || language;
      const cacheKey = `${activeBook.id}::${chapterTitle}::${targetLang}`;

      if (!forceRefresh && chapterLessonsMap[cacheKey]) {
        setChapterLessonError(null);
        return;
      }

      setIsChapterLessonLoading(true);
      setChapterLessonError(null);
      try {
        const res = await fetch("/api/chapter-lesson", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookTitle: activeBook.title,
            chapterTitle,
            chapterText,
            language: targetLang,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          lesson?: Omit<ChapterLesson, "chapterTitle" | "language" | "generatedAt">;
          language?: ExplanationLanguage;
          error?: string;
        };

        if (!res.ok || !data.lesson) {
          throw new Error(data.error || "Could not summarize this chapter right now.");
        }

        const fullLesson: ChapterLesson = {
          ...data.lesson,
          chapterTitle,
          language: data.language || targetLang,
          generatedAt: Date.now(),
        };

        setChapterLessonsMap((prev) => ({
          ...prev,
          [cacheKey]: fullLesson,
        }));
      } catch (err) {
        setChapterLessonError(
          err instanceof Error
            ? err.message
            : "Unable to generate chapter summary right now. Please try again."
        );
      } finally {
        setIsChapterLessonLoading(false);
      }
    },
    [activeBook, chapterLessonsMap, language]
  );

  const handleSendChatMessage = useCallback(
    async (messageText: string) => {
      if (!activeBook || !activeStep || !messageText.trim()) return;
      const bookId = activeBook.id;
      const existingHistory = chatMap[bookId] || [];

      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}-u`,
        role: "user",
        text: messageText.trim(),
        createdAt: Date.now(),
        stepIndex: activeStep.index,
      };

      setChatMap((prev) => ({
        ...prev,
        [bookId]: [...(prev[bookId] || []), userMsg],
      }));
      setIsChatLoading(true);
      setChatError(null);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookTitle: activeBook.title,
            chapterTitle: `${activeStep.chapterTitle} — ${activeStep.title}`,
            stepText: activeStep.text,
            language,
            history: existingHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
            message: messageText.trim(),
          }),
        });

        const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
        if (!res.ok || !data.reply) {
          throw new Error(data.error || "Golpo Buri could not reply right now.");
        }

        const modelMsg: ChatMessage = {
          id: `msg-${Date.now()}-m`,
          role: "model",
          text: data.reply,
          createdAt: Date.now(),
          stepIndex: activeStep.index,
        };

        setChatMap((prev) => ({
          ...prev,
          [bookId]: [...(prev[bookId] || []), modelMsg],
        }));
      } catch (err) {
        setChatError(
          err instanceof Error ? err.message : "Unable to reach Golpo Buri right now."
        );
      } finally {
        setIsChatLoading(false);
      }
    },
    [activeBook, activeStep, chatMap, language]
  );

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activeView={activeView}
        hasActiveBook={Boolean(activeBook)}
        savedNotesCount={savedNotes.length}
        onNavigate={(view) => {
          if (view === "reader" && !activeBook) return;
          setActiveView(view);
        }}
        onOpenUpload={() => setIsUploadOpen(true)}
      />

      {activeView === "library" && (
        <LibraryView
          books={books}
          activeBookId={activeBook?.id || null}
          theme={theme}
          language={language}
          onThemeChange={setTheme}
          onLanguageChange={setLanguage}
          onOpenBook={(id) => handleOpenBook(id)}
          onToggleDailyMode={handleToggleDailyMode}
          onDeleteBook={handleDeleteBook}
          onOpenUpload={() => setIsUploadOpen(true)}
        />
      )}

      {activeView === "reader" && activeBook && (
        <ReaderView
          book={activeBook}
          theme={theme}
          language={language}
          fontSize={fontSize}
          speed={speed}
          explanation={activeExplanation}
          isExplainLoading={isExplainLoading}
          isExplainStreaming={isExplainStreaming}
          explainError={explainError}
          chapterLesson={activeChapterLesson}
          isChapterLessonLoading={isChapterLessonLoading}
          chapterLessonError={chapterLessonError}
          chatMessages={chatMap[activeBook.id] || []}
          isChatLoading={isChatLoading}
          chatError={chatError}
          savedNotes={savedNotes}
          onThemeChange={setTheme}
          onLanguageChange={setLanguage}
          onFontSizeChange={setFontSize}
          onSpeedChange={setSpeed}
          onBackToLibrary={() => setActiveView("library")}
          onStepChange={handleStepChange}
          onToggleStepComplete={handleToggleStepComplete}
          onCompleteChapter={handleCompleteChapter}
          onToggleDailyMode={() => handleToggleDailyMode(activeBook.id)}
          onReadAheadToChapter={handleReadAheadToChapter}
          onToggleBookmark={handleToggleBookmark}
          onSaveTakeaway={handleSaveTakeaway}
          onAddPersonalNote={handleAddPersonalNote}
          onDeleteNote={handleDeleteNote}
          onRequestExplain={handleRequestExplain}
          onRequestChapterLesson={handleRequestChapterLesson}
          onSendChatMessage={handleSendChatMessage}
        />
      )}

      {activeView === "notes" && (
        <SavedNotesView
          notes={savedNotes}
          onOpenNoteStep={(bookId, stepIdx) => handleOpenBook(bookId, stepIdx)}
          onDeleteNote={handleDeleteNote}
          onGoLibrary={() => setActiveView("library")}
        />
      )}

      <UploadBookModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onBookCreated={handleBookCreated}
      />
    </div>
  );
}
