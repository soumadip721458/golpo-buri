import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bookmark,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Circle,
  Lightbulb,
  Lock,
  MessageCircle,
  Minus,
  Moon,
  Plus,
  Sun,
  Volume2,
} from "lucide-react";
import type {
  AudioSource,
  Book,
  ChapterLesson,
  ChatMessage,
  ExplanationLanguage,
  PlaybackSpeed,
  ReadingTheme,
  SavedNote,
  StepExplanation,
} from "../types/book";
import {
  buildChapterLessonSpokenItems,
  buildExplanationSpokenItems,
  splitTextIntoParagraphSentences,
} from "../utils/sentences";
import { getBookChapters, getDailySummary } from "../utils/chapters";
import { useReadAloud } from "../hooks/useReadAloud";
import { ExplanationPanel } from "./ExplanationPanel";
import { ChapterLessonCard } from "./ChapterLessonCard";
import { AudioPlayerBar } from "./AudioPlayerBar";
import { StudySidebar, type SidebarTab } from "./StudySidebar";

interface ReaderViewProps {
  book: Book;
  theme: ReadingTheme;
  language: ExplanationLanguage;
  fontSize: number;
  speed: PlaybackSpeed;
  explanation: StepExplanation | null;
  isExplainLoading: boolean;
  isExplainStreaming: boolean;
  explainError: string | null;
  chapterLesson: ChapterLesson | null;
  isChapterLessonLoading: boolean;
  chapterLessonError: string | null;
  chatMessages: ChatMessage[];
  isChatLoading: boolean;
  chatError: string | null;
  savedNotes: SavedNote[];
  onThemeChange: (theme: ReadingTheme) => void;
  onLanguageChange: (language: ExplanationLanguage) => void;
  onFontSizeChange: (size: number) => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  onBackToLibrary: () => void;
  onStepChange: (nextIndex: number) => void;
  onToggleStepComplete: (stepId: string, forceComplete?: boolean) => void;
  onCompleteChapter: (chapterIndex: number, stepIds: string[]) => void;
  onToggleDailyMode: () => void;
  onReadAheadToChapter: (chapterIndex: number, targetStepIndex: number) => void;
  onToggleBookmark: () => void;
  onSaveTakeaway: (takeaway: string) => void;
  onAddPersonalNote: (content: string) => void;
  onDeleteNote: (noteId: string) => void;
  onRequestExplain: (forceRefresh?: boolean, overrideLang?: ExplanationLanguage) => Promise<void>;
  onRequestChapterLesson: (
    chapterTitle: string,
    chapterText: string,
    forceRefresh?: boolean,
    overrideLang?: ExplanationLanguage
  ) => Promise<void>;
  onSendChatMessage: (message: string) => void;
}

export function ReaderView({
  book,
  theme,
  language,
  fontSize,
  speed,
  explanation,
  isExplainLoading,
  isExplainStreaming,
  explainError,
  chapterLesson,
  isChapterLessonLoading,
  chapterLessonError,
  chatMessages,
  isChatLoading,
  chatError,
  savedNotes,
  onThemeChange,
  onLanguageChange,
  onFontSizeChange,
  onSpeedChange,
  onBackToLibrary,
  onStepChange,
  onToggleStepComplete,
  onCompleteChapter,
  onToggleDailyMode,
  onReadAheadToChapter,
  onToggleBookmark,
  onSaveTakeaway,
  onAddPersonalNote,
  onDeleteNote,
  onRequestExplain,
  onRequestChapterLesson,
  onSendChatMessage,
}: ReaderViewProps) {
  const [audioSource, setAudioSource] = useState<AudioSource>("original");
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("chat");
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isLessonPanelRevealed, setIsLessonPanelRevealed] = useState(false);

  const explanationAnchorRef = useRef<HTMLDivElement | null>(null);
  const lessonAnchorRef = useRef<HTMLDivElement | null>(null);
  const readingTopRef = useRef<HTMLDivElement | null>(null);
  const pendingPlayExplanationRef = useRef(false);
  const pendingPlayLessonRef = useRef(false);

  const stepIndex = Math.max(0, Math.min(book.currentStepIndex, book.steps.length - 1));
  const currentStep = book.steps[stepIndex];
  const totalSteps = book.steps.length;
  const completedCount = book.completedStepIds.length;
  const completionPct = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;
  const isStepCompleted = currentStep ? book.completedStepIds.includes(currentStep.id) : false;

  const dailySummary = useMemo(() => getDailySummary(book), [book]);

  // Chapter boundary info for "Finish Chapter & Learn Lesson" and Daily 1-Chapter Mode
  const chapterMeta = useMemo(() => {
    const chapters = getBookChapters(book);
    if (!currentStep || chapters.length === 0) {
      return {
        chapterIndex: 0,
        chapterNumber: 1,
        totalChapters: 1,
        chapterTitle: "",
        chapterSteps: [] as typeof book.steps,
        chapterText: "",
        isLastStepOfChapter: false,
        nextChapterIndex: -1,
        nextChapterFirstStepIndex: -1,
        nextChapterTitle: undefined as string | undefined,
        isNextChapterLocked: false,
        todayChapterFirstStepIndex: 0,
      };
    }

    const activeChapter =
      chapters.find(
        (ch) => stepIndex >= ch.firstStepIndex && stepIndex <= ch.lastStepIndex
      ) || chapters[0];

    const isLastStepOfChapter = activeChapter.lastStepIndex === stepIndex;
    const nextChapter = chapters[activeChapter.chapterIndex + 1];
    const isNextChapterLocked = Boolean(
      nextChapter &&
        dailySummary.enabled &&
        nextChapter.chapterIndex >= dailySummary.unlockedChapters
    );
    const todayChapter = chapters[dailySummary.todayChapterIndex] || chapters[0];

    return {
      chapterIndex: activeChapter.chapterIndex,
      chapterNumber: activeChapter.chapterNumber,
      totalChapters: chapters.length,
      chapterTitle: activeChapter.chapterTitle,
      chapterSteps: activeChapter.steps,
      chapterText: activeChapter.steps.map((s) => `${s.title}\n${s.text}`).join("\n\n"),
      isLastStepOfChapter,
      nextChapterIndex: nextChapter ? nextChapter.chapterIndex : -1,
      nextChapterFirstStepIndex: nextChapter ? nextChapter.firstStepIndex : -1,
      nextChapterTitle: nextChapter?.chapterTitle,
      isNextChapterLocked,
      todayChapterFirstStepIndex: todayChapter ? todayChapter.firstStepIndex : 0,
    };
  }, [book, currentStep, dailySummary.enabled, dailySummary.todayChapterIndex, dailySummary.unlockedChapters, stepIndex]);

  const isBookmarked = useMemo(
    () =>
      savedNotes.some(
        (n) => n.bookId === book.id && n.stepId === currentStep?.id && n.type === "bookmark"
      ),
    [book.id, currentStep?.id, savedNotes]
  );

  const isTakeawaySaved = useMemo(
    () =>
      Boolean(
        explanation?.takeaway &&
          savedNotes.some(
            (n) =>
              n.bookId === book.id &&
              n.stepId === currentStep?.id &&
              n.type === "takeaway" &&
              n.content === explanation.takeaway
          )
      ),
    [book.id, currentStep?.id, explanation?.takeaway, savedNotes]
  );

  const isLessonSaved = useMemo(() => {
    if (!chapterLesson) return false;
    const expected = `${chapterLesson.coreLessonTitle}: ${chapterLesson.coreLesson}`;
    return savedNotes.some(
      (n) => n.bookId === book.id && n.type === "takeaway" && n.content === expected
    );
  }, [book.id, chapterLesson, savedNotes]);

  const originalSegmented = useMemo(
    () => splitTextIntoParagraphSentences(currentStep?.text || ""),
    [currentStep?.text]
  );

  const explanationSpokenItems = useMemo(
    () => buildExplanationSpokenItems(explanation),
    [explanation]
  );

  const lessonSpokenItems = useMemo(
    () => buildChapterLessonSpokenItems(chapterLesson),
    [chapterLesson]
  );

  const activeSpokenChunks = useMemo(() => {
    if (audioSource === "lesson") {
      return lessonSpokenItems.map((item) => ({
        text: item.text,
        pauseAfterMs: item.pauseAfterMs,
        isParagraphEnd: item.isParagraphEnd,
      }));
    }
    if (audioSource === "explanation") {
      return explanationSpokenItems.map((item) => ({
        text: item.text,
        pauseAfterMs: item.pauseAfterMs,
        isParagraphEnd: item.isParagraphEnd,
      }));
    }
    return originalSegmented.flat.map((item) => ({
      text: item.text,
      pauseAfterMs: item.pauseAfterMs,
      isParagraphEnd: item.isParagraphEnd,
    }));
  }, [audioSource, explanationSpokenItems, lessonSpokenItems, originalSegmented.flat]);

  const triggerChapterLesson = (
    forceRefresh = false,
    overrideLang?: ExplanationLanguage,
    scrollIntoView = true
  ) => {
    if (!currentStep) return;
    setIsLessonPanelRevealed(true);
    onCompleteChapter(
      chapterMeta.chapterIndex,
      chapterMeta.chapterSteps.map((s) => s.id)
    );
    void onRequestChapterLesson(
      chapterMeta.chapterTitle,
      chapterMeta.chapterText,
      forceRefresh,
      overrideLang
    );
    if (scrollIntoView) {
      setTimeout(() => {
        lessonAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    }
  };

  const readAloud = useReadAloud({
    chunks: activeSpokenChunks,
    source: audioSource,
    language,
    speed,
    onComplete: () => {
      if (currentStep && audioSource === "original") {
        onToggleStepComplete(currentStep.id, true);
        // Automatically reveal and summarize what we learned when finishing listening to the chapter!
        if (chapterMeta.isLastStepOfChapter) {
          triggerChapterLesson(false, undefined, true);
        }
      }
    },
  });

  // Scroll smoothly to top of reading canvas when step changes, and hide lesson card until triggered or already cached on final step
  useEffect(() => {
    readingTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setIsLessonPanelRevealed(false);
  }, [stepIndex, book.id]);

  // If user requested "Listen to Explanation" right as explanation finished streaming, start playing
  useEffect(() => {
    if (
      pendingPlayExplanationRef.current &&
      !isExplainLoading &&
      !isExplainStreaming &&
      explanation &&
      audioSource === "explanation" &&
      explanationSpokenItems.length > 0
    ) {
      pendingPlayExplanationRef.current = false;
      readAloud.playFromSentence(0);
    }
  }, [audioSource, explanation, explanationSpokenItems.length, isExplainLoading, isExplainStreaming, readAloud]);

  // If user requested "Listen to Lesson Aloud" right as lesson finished loading, start playing
  useEffect(() => {
    if (
      pendingPlayLessonRef.current &&
      chapterLesson &&
      audioSource === "lesson" &&
      lessonSpokenItems.length > 0
    ) {
      pendingPlayLessonRef.current = false;
      readAloud.playFromSentence(0);
    }
  }, [audioSource, chapterLesson, lessonSpokenItems.length, readAloud]);

  const handleSourceChange = (nextSource: AudioSource) => {
    readAloud.stop();
    setAudioSource(nextSource);
    if (nextSource === "explanation" && !explanation && !isExplainLoading) {
      void onRequestExplain(false);
    } else if (nextSource === "lesson") {
      setIsLessonPanelRevealed(true);
      if (!chapterLesson && !isChapterLessonLoading) {
        triggerChapterLesson(false, undefined, true);
      } else {
        setTimeout(() => {
          lessonAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
      }
    }
  };

  const handleListenOriginal = () => {
    if (audioSource !== "original") {
      setAudioSource("original");
      setTimeout(() => readAloud.playFromSentence(0), 30);
    } else {
      readAloud.togglePlayPause();
    }
  };

  const handleListenExplanation = () => {
    if (!explanation) {
      setAudioSource("explanation");
      pendingPlayExplanationRef.current = true;
      void onRequestExplain(false);
      return;
    }
    if (audioSource !== "explanation") {
      setAudioSource("explanation");
      pendingPlayExplanationRef.current = true;
    } else {
      readAloud.togglePlayPause();
    }
  };

  const handleListenLesson = () => {
    if (!chapterLesson) {
      setAudioSource("lesson");
      pendingPlayLessonRef.current = true;
      triggerChapterLesson(false, undefined, false);
      return;
    }
    if (audioSource !== "lesson") {
      setAudioSource("lesson");
      pendingPlayLessonRef.current = true;
    } else {
      readAloud.togglePlayPause();
    }
  };

  const handlePlayOriginalSentence = (sentenceIdx: number) => {
    if (audioSource !== "original") {
      setAudioSource("original");
      setTimeout(() => readAloud.playFromSentence(sentenceIdx), 30);
    } else {
      readAloud.playFromSentence(sentenceIdx);
    }
  };

  const handlePlayExplanationSentence = (sentenceIdx: number) => {
    if (audioSource !== "explanation") {
      setAudioSource("explanation");
      setTimeout(() => readAloud.playFromSentence(sentenceIdx), 30);
    } else {
      readAloud.playFromSentence(sentenceIdx);
    }
  };

  const handlePlayLessonSentence = (sentenceIdx: number) => {
    if (audioSource !== "lesson") {
      setAudioSource("lesson");
      setTimeout(() => readAloud.playFromSentence(sentenceIdx), 30);
    } else {
      readAloud.playFromSentence(sentenceIdx);
    }
  };

  const handleExplainClick = () => {
    void onRequestExplain(false);
    setTimeout(() => {
      explanationAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const handleLanguageSwitchInReader = (nextLang: ExplanationLanguage) => {
    onLanguageChange(nextLang);
    if (explanation) {
      void onRequestExplain(false, nextLang);
    }
    if (isLessonPanelRevealed || chapterLesson) {
      void onRequestChapterLesson(
        chapterMeta.chapterTitle,
        chapterMeta.chapterText,
        false,
        nextLang
      );
    }
  };

  const handleToggleCurrentStepComplete = () => {
    if (!currentStep) return;
    const willBeCompleted = !isStepCompleted;
    onToggleStepComplete(currentStep.id);
    if (willBeCompleted && chapterMeta.isLastStepOfChapter) {
      triggerChapterLesson(false, undefined, true);
    }
  };

  const handleGoNextStep = () => {
    if (currentStep) {
      onToggleStepComplete(currentStep.id, true);
    }
    if (chapterMeta.isLastStepOfChapter && chapterMeta.isNextChapterLocked) {
      triggerChapterLesson(false, undefined, true);
      return;
    }
    if (stepIndex < totalSteps - 1) {
      readAloud.stop();
      setAudioSource("original");
      onStepChange(stepIndex + 1);
    }
  };

  const handleGoPrevStep = () => {
    if (stepIndex > 0) {
      readAloud.stop();
      setAudioSource("original");
      onStepChange(stepIndex - 1);
    }
  };

  const handleGoNextChapter = () => {
    if (chapterMeta.nextChapterFirstStepIndex >= 0) {
      readAloud.stop();
      setAudioSource("original");
      onStepChange(chapterMeta.nextChapterFirstStepIndex);
    }
  };

  const handleReadAheadNextChapter = () => {
    if (chapterMeta.nextChapterIndex >= 0 && chapterMeta.nextChapterFirstStepIndex >= 0) {
      readAloud.stop();
      setAudioSource("original");
      onReadAheadToChapter(chapterMeta.nextChapterIndex, chapterMeta.nextChapterFirstStepIndex);
    }
  };

  if (!currentStep) return null;

  const estimatedMinutes = Math.max(1, Math.round(currentStep.wordCount / 160));
  const showLessonCard =
    isLessonPanelRevealed ||
    isChapterLessonLoading ||
    Boolean(chapterLessonError) ||
    (chapterMeta.isLastStepOfChapter && Boolean(chapterLesson));

  return (
    <div className="min-h-[calc(100vh-65px)] flex flex-col">
      {/* Reading Comfort & Progress Strip */}
      <div
        className="border-b transition-colors"
        style={{
          backgroundColor: "var(--gb-canvas)",
          borderColor: "var(--gb-border)",
        }}
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          {/* Left: Back to library + book title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                readAloud.stop();
                onBackToLibrary();
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                backgroundColor: "var(--gb-surface-muted)",
                color: "var(--gb-ink)",
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Library</span>
            </button>

            <div className="min-w-0">
              <p
                className="font-serif-book text-sm font-semibold truncate max-w-[200px] sm:max-w-[340px]"
                style={{ color: "var(--gb-ink)" }}
              >
                {book.title}
              </p>
              <p className="text-[11px] tabular-nums" style={{ color: "var(--gb-ink-muted)" }}>
                Step {stepIndex + 1} of {totalSteps} · {completedCount}/{totalSteps} completed ({completionPct}%)
              </p>
            </div>
          </div>

          {/* Right: Reading Comfort Controls (Font, Theme, Bookmark, Ask Buri Drawer on mobile) */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Font size */}
            <div
              className="inline-flex items-center rounded-lg border"
              style={{
                borderColor: "var(--gb-border)",
                backgroundColor: "var(--gb-surface)",
              }}
              role="group"
              aria-label="Text size"
            >
              <button
                type="button"
                onClick={() => onFontSizeChange(Math.max(15, fontSize - 1))}
                aria-label="Decrease reading font size"
                className="flex h-8 w-8 items-center justify-center cursor-pointer"
                style={{ color: "var(--gb-ink-secondary)" }}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span
                className="px-1.5 text-xs font-medium tabular-nums"
                style={{ color: "var(--gb-ink-muted)" }}
              >
                {fontSize}px
              </span>
              <button
                type="button"
                onClick={() => onFontSizeChange(Math.min(24, fontSize + 1))}
                aria-label="Increase reading font size"
                className="flex h-8 w-8 items-center justify-center cursor-pointer"
                style={{ color: "var(--gb-ink-secondary)" }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Theme toggle */}
            <div
              className="inline-flex items-center gap-0.5 rounded-lg p-0.5"
              style={{ backgroundColor: "var(--gb-surface-muted)" }}
              role="group"
              aria-label="Reading theme"
            >
              {(
                [
                  { id: "sepia", label: "Sepia", icon: BookOpen },
                  { id: "light", label: "Light", icon: Sun },
                  { id: "dark", label: "Dark", icon: Moon },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onThemeChange(opt.id)}
                    title={`${opt.label} theme`}
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? "var(--gb-surface)" : "transparent",
                      color: active ? "var(--gb-ink)" : "var(--gb-ink-muted)",
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Daily 1-Chapter Mode Toggle */}
            <button
              type="button"
              onClick={onToggleDailyMode}
              role="switch"
              aria-checked={dailySummary.enabled}
              title="Toggle Daily 1-Chapter Paced Reading Mode"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                borderColor: dailySummary.enabled ? "var(--gb-accent)" : "var(--gb-border)",
                backgroundColor: dailySummary.enabled
                  ? "var(--gb-accent-soft)"
                  : "var(--gb-surface)",
                color: dailySummary.enabled ? "var(--gb-accent)" : "var(--gb-ink-secondary)",
              }}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">
                {dailySummary.enabled ? "Daily Mode: On" : "Daily Mode"}
              </span>
            </button>

            {/* Bookmark Step */}
            <button
              type="button"
              onClick={onToggleBookmark}
              title={isBookmarked ? "Remove bookmark" : "Bookmark this step"}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                borderColor: isBookmarked ? "var(--gb-accent)" : "var(--gb-border)",
                backgroundColor: isBookmarked ? "var(--gb-accent-soft)" : "var(--gb-surface)",
                color: isBookmarked ? "var(--gb-accent)" : "var(--gb-ink)",
              }}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? "fill-current" : ""}`} />
              <span className="hidden md:inline">{isBookmarked ? "Bookmarked" : "Bookmark"}</span>
            </button>

            {/* Mobile / Tablet Sidebar Trigger */}
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="inline-flex xl:hidden h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: "var(--gb-accent)",
                color: "var(--gb-accent-ink)",
              }}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Ask Buri</span>
            </button>
          </div>
        </div>

        {/* Clean continuous book progress bar */}
        <div className="h-[3px] w-full" style={{ backgroundColor: "var(--gb-surface-muted)" }}>
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${completionPct}%`,
              backgroundColor: "var(--gb-accent)",
            }}
          />
        </div>
      </div>

      {/* Main Split: Distraction-Free Reading Column + Collapsible Study Sidebar */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        {/* Left/Center Reading Stage */}
        <main className="flex-1 min-w-0 px-4 pt-8 pb-32 sm:px-8 lg:px-12 lg:pt-10">
          <div ref={readingTopRef} className="mx-auto max-w-[68ch]">
            {/* Daily 1-Chapter Mode Progress Tracker Strip */}
            {dailySummary.enabled && (
              <div
                className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs"
                style={{
                  backgroundColor: "var(--gb-surface)",
                  borderColor: "var(--gb-border)",
                }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <CalendarDays className="h-4 w-4 shrink-0" style={{ color: "var(--gb-accent)" }} />
                  <span className="font-semibold tabular-nums" style={{ color: "var(--gb-ink)" }}>
                    Day {dailySummary.dayNumber}: Chapter {chapterMeta.chapterNumber} of{" "}
                    {chapterMeta.totalChapters}
                  </span>
                  <span aria-hidden="true" style={{ color: "var(--gb-ink-muted)" }}>
                    ·
                  </span>
                  <span style={{ color: "var(--gb-ink-secondary)" }}>
                    {chapterMeta.chapterIndex === dailySummary.todayChapterIndex
                      ? dailySummary.isTodayChapterCompleted
                        ? "Today's Chapter Completed"
                        : "Today's Chapter"
                      : "Previously Unlocked Chapter"}
                  </span>
                </div>

                {chapterMeta.chapterIndex !== dailySummary.todayChapterIndex && (
                  <button
                    type="button"
                    onClick={() => {
                      readAloud.stop();
                      setAudioSource("original");
                      onStepChange(chapterMeta.todayChapterFirstStepIndex);
                    }}
                    className="font-medium underline cursor-pointer"
                    style={{ color: "var(--gb-accent)" }}
                  >
                    Go to Today&rsquo;s Chapter
                  </button>
                )}
              </div>
            )}

            {/* Unboxed Editorial Metadata */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{ color: "var(--gb-ink-muted)" }}
            >
              <div>
                <span>{currentStep.chapterTitle}</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="tabular-nums">
                  Step {stepIndex + 1} of {totalSteps}
                </span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="tabular-nums">{estimatedMinutes} min read</span>
              </div>

              <button
                type="button"
                onClick={handleToggleCurrentStepComplete}
                className="inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer"
                style={{
                  color: isStepCompleted ? "var(--gb-success)" : "var(--gb-ink-muted)",
                }}
              >
                {isStepCompleted ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Completed</span>
                  </>
                ) : (
                  <>
                    <Circle className="h-3.5 w-3.5" />
                    <span>Mark Complete</span>
                  </>
                )}
              </button>
            </div>

            {/* Step Title */}
            <h1
              className="font-serif-book mt-3 text-2xl font-semibold leading-tight tracking-tight sm:text-3xl"
              style={{ color: "var(--gb-ink)", textWrap: "balance" }}
            >
              {currentStep.title}
            </h1>

            <hr className="my-6" style={{ borderColor: "var(--gb-border)" }} />

            {/* Book Prose with Live Click-to-Read & Sentence Highlighting */}
            <article
              aria-label="Original book text"
              className="font-serif-book space-y-6"
              style={{
                fontSize: `${fontSize}px`,
                lineHeight: 1.85,
                color: "var(--gb-ink)",
              }}
            >
              {originalSegmented.paragraphs.map((paragraphSentences, pIdx) => (
                <p key={pIdx}>
                  {paragraphSentences.map((sentence, sIdx) => {
                    const isHighlighted =
                      audioSource === "original" &&
                      readAloud.activeSentenceIndex === sentence.globalIndex;
                    return (
                      <span key={sentence.globalIndex}>
                        <span
                          onClick={() => handlePlayOriginalSentence(sentence.globalIndex)}
                          title="Click any sentence to hear it read aloud"
                          className={`cursor-pointer transition-colors ${
                            isHighlighted ? "gb-spoken-active" : "gb-sentence-hover"
                          }`}
                        >
                          {sentence.text}
                        </span>
                        {sIdx < paragraphSentences.length - 1 ? " " : ""}
                      </span>
                    );
                  })}
                </p>
              ))}
            </article>

            {/* Helpful whisper tip + Primary Reading Actions */}
            <div
              className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-6"
              style={{ borderColor: "var(--gb-border)" }}
            >
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleExplainClick}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: "var(--gb-accent)",
                    color: "var(--gb-accent-ink)",
                  }}
                >
                  <Lightbulb className="h-4 w-4" />
                  <span>Explain Simply (Step-by-Step)</span>
                </button>

                <button
                  type="button"
                  onClick={handleListenOriginal}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    borderColor: "var(--gb-border-strong)",
                    backgroundColor: "var(--gb-surface)",
                    color: "var(--gb-ink)",
                  }}
                >
                  <Volume2 className="h-4 w-4" style={{ color: "var(--gb-accent)" }} />
                  <span>
                    {audioSource === "original" && readAloud.isPlaying
                      ? "Pause Reading"
                      : "Listen to Passage"}
                  </span>
                </button>
              </div>

              <span className="text-xs" style={{ color: "var(--gb-ink-muted)" }}>
                Tip: Click any sentence to listen from there
              </span>
            </div>

            {/* Golpo Buri AI Tutor Explanation Card */}
            <div ref={explanationAnchorRef}>
              <ExplanationPanel
                explanation={explanation}
                spokenItems={explanationSpokenItems}
                language={language}
                isLoading={isExplainLoading}
                isStreaming={isExplainStreaming}
                error={explainError}
                activeSpokenIndex={readAloud.activeSentenceIndex}
                isReadingExplanation={audioSource === "explanation"}
                isTakeawaySaved={isTakeawaySaved}
                onLanguageChange={handleLanguageSwitchInReader}
                onRequestExplain={(force) => {
                  void onRequestExplain(force);
                }}
                onPlayExplanationSentence={handlePlayExplanationSentence}
                onListenExplanation={handleListenExplanation}
                onSaveTakeaway={onSaveTakeaway}
              />
            </div>

            {/* Warm Chapter Completion Prompt + "Finish Chapter & Learn Lesson" Button */}
            <div
              className="mt-8 flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between"
              style={{
                backgroundColor: "var(--gb-surface)",
                borderColor: chapterMeta.isLastStepOfChapter
                  ? "var(--gb-accent)"
                  : "var(--gb-border)",
              }}
            >
              <div>
                <p className="text-xs font-medium" style={{ color: "var(--gb-accent)" }}>
                  {chapterMeta.isLastStepOfChapter
                    ? "End of Chapter Reached"
                    : chapterMeta.chapterTitle}
                </p>
                <p
                  className="font-serif-book mt-1 text-base font-medium"
                  style={{ color: "var(--gb-ink)" }}
                >
                  {chapterMeta.isLastStepOfChapter
                    ? "Ready to wrap up this chapter with Golpo Buri?"
                    : "Want Golpo Buri to wrap up this whole chapter right now?"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => triggerChapterLesson(false, undefined, true)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
                style={{
                  backgroundColor: "var(--gb-accent)",
                  color: "var(--gb-accent-ink)",
                }}
              >
                <Award className="h-4 w-4" />
                <span>Finish Chapter &amp; Learn Lesson</span>
              </button>
            </div>

            {/* Special Warm Summary Card: "What We Learned from This Chapter (এই অধ্যায় থেকে কী শিখলাম)" */}
            <div ref={lessonAnchorRef}>
              {showLessonCard && (
                <ChapterLessonCard
                  chapterTitle={chapterMeta.chapterTitle}
                  lesson={chapterLesson}
                  spokenItems={lessonSpokenItems}
                  language={language}
                  isLoading={isChapterLessonLoading}
                  error={chapterLessonError}
                  activeSpokenIndex={readAloud.activeSentenceIndex}
                  isReadingLesson={audioSource === "lesson"}
                  isPlayingLesson={audioSource === "lesson" && readAloud.isPlaying}
                  isLessonSaved={isLessonSaved}
                  hasNextChapter={chapterMeta.nextChapterFirstStepIndex >= 0}
                  isNextChapterLocked={chapterMeta.isNextChapterLocked}
                  nextChapterTitle={chapterMeta.nextChapterTitle}
                  onLanguageChange={handleLanguageSwitchInReader}
                  onRegenerate={() => triggerChapterLesson(true, undefined, false)}
                  onListenLesson={handleListenLesson}
                  onPlayLessonSentence={handlePlayLessonSentence}
                  onSaveLesson={onSaveTakeaway}
                  onGoNextChapter={handleGoNextChapter}
                  onReadAhead={handleReadAheadNextChapter}
                />
              )}
            </div>

            {/* Daily Paced Gate Card at the end of Today's Chapter */}
            {dailySummary.enabled &&
              chapterMeta.isLastStepOfChapter &&
              chapterMeta.isNextChapterLocked && (
                <div
                  className="mt-8 flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between"
                  style={{
                    backgroundColor: "var(--gb-canvas)",
                    borderColor: "var(--gb-border-strong)",
                  }}
                >
                  <div className="flex items-start gap-3">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--gb-accent)" }} />
                    <div>
                      <p className="text-sm font-semibold" style={{ color: "var(--gb-ink)" }}>
                        Tomorrow&rsquo;s Chapter Awaits ({chapterMeta.nextChapterTitle})
                      </p>
                      <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--gb-ink-secondary)" }}>
                        Daily 1-Chapter Mode unlocks Chapter {chapterMeta.chapterNumber + 1} tomorrow
                        so today&rsquo;s story settles gently. Want to keep going right now?
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleReadAheadNextChapter}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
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
              )}

            {/* Sequential Step Navigation Footer */}
            <nav
              aria-label="Step pagination"
              className="mt-10 flex items-center justify-between gap-4 border-t pt-6"
              style={{ borderColor: "var(--gb-border)" }}
            >
              <button
                type="button"
                onClick={handleGoPrevStep}
                disabled={stepIndex === 0}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-40 cursor-pointer"
                style={{
                  borderColor: "var(--gb-border-strong)",
                  backgroundColor: "var(--gb-surface)",
                  color: "var(--gb-ink)",
                }}
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Previous Step</span>
              </button>

              {stepIndex < totalSteps - 1 ? (
                chapterMeta.isLastStepOfChapter && chapterMeta.isNextChapterLocked ? (
                  <button
                    type="button"
                    onClick={handleReadAheadNextChapter}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-5 py-2 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
                    style={{
                      borderColor: "var(--gb-border-strong)",
                      backgroundColor: "var(--gb-surface)",
                      color: "var(--gb-ink)",
                    }}
                  >
                    <span>Read Ahead Anyway</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleGoNextStep}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-5 py-2 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
                    style={{
                      borderColor: "var(--gb-border-strong)",
                      backgroundColor: "var(--gb-surface)",
                      color: "var(--gb-ink)",
                    }}
                  >
                    <span>Complete &amp; Next Step</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => triggerChapterLesson(false, undefined, true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isStepCompleted ? "var(--gb-success-soft)" : "var(--gb-accent)",
                    color: isStepCompleted ? "var(--gb-success)" : "var(--gb-accent-ink)",
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{isStepCompleted ? "Book Finished" : "Finish Book & Learn Lesson"}</span>
                </button>
              )}
            </nav>
          </div>
        </main>

        {/* Right Study Sidebar: Ask Golpo Buri, Steps, Saved Notes */}
        <StudySidebar
          book={book}
          currentStepIndex={stepIndex}
          language={language}
          activeTab={sidebarTab}
          isOpenMobile={isMobileSidebarOpen}
          messages={chatMessages}
          savedNotes={savedNotes}
          isChatLoading={isChatLoading}
          chatError={chatError}
          onTabChange={setSidebarTab}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onSelectStep={(idx) => {
            readAloud.stop();
            setAudioSource("original");
            onStepChange(idx);
          }}
          onReadAheadToChapter={(chapterIdx, targetStepIdx) => {
            readAloud.stop();
            setAudioSource("original");
            onReadAheadToChapter(chapterIdx, targetStepIdx);
          }}
          onSendMessage={onSendChatMessage}
          onAddPersonalNote={onAddPersonalNote}
          onDeleteNote={onDeleteNote}
        />
      </div>

      {/* Docked Bottom Read-Aloud Audio Player */}
      <AudioPlayerBar
        source={audioSource}
        hasExplanation={Boolean(explanation)}
        hasChapterLesson={Boolean(chapterLesson)}
        speed={speed}
        isPlaying={readAloud.isPlaying}
        isLoadingAudio={readAloud.isLoadingAudio}
        activeSentenceIndex={readAloud.activeSentenceIndex}
        totalSentences={activeSpokenChunks.length}
        canPrevStep={stepIndex > 0}
        canNextStep={stepIndex < totalSteps - 1}
        error={readAloud.error}
        onSourceChange={handleSourceChange}
        onSpeedChange={onSpeedChange}
        onTogglePlay={() => {
          if (audioSource === "explanation" && !explanation && !isExplainLoading) {
            pendingPlayExplanationRef.current = true;
            void onRequestExplain(false);
            return;
          }
          if (audioSource === "lesson" && !chapterLesson && !isChapterLessonLoading) {
            pendingPlayLessonRef.current = true;
            triggerChapterLesson(false, undefined, false);
            return;
          }
          readAloud.togglePlayPause();
        }}
        onPrevStep={handleGoPrevStep}
        onNextStep={handleGoNextStep}
        onDismissError={readAloud.clearError}
      />
    </div>
  );
}
