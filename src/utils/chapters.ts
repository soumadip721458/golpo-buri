import type { Book, BookStep, DailyReadingConfig } from "../types/book";

export interface ChapterGroup {
  chapterIndex: number; // 0-based
  chapterNumber: number; // 1-based
  chapterTitle: string;
  steps: BookStep[];
  firstStepIndex: number;
  lastStepIndex: number;
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function daysBetweenDateKeys(earlierKey: string, laterKey: string): number {
  const parse = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return Date.UTC(y || 2025, (m || 1) - 1, d || 1);
  };
  const diffMs = parse(laterKey) - parse(earlierKey);
  return Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
}

export function getBookChapters(book: Book): ChapterGroup[] {
  const groups: ChapterGroup[] = [];

  for (let i = 0; i < book.steps.length; i++) {
    const step = book.steps[i];
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.chapterTitle === step.chapterTitle) {
      lastGroup.steps.push(step);
      lastGroup.lastStepIndex = i;
    } else {
      groups.push({
        chapterIndex: groups.length,
        chapterNumber: groups.length + 1,
        chapterTitle: step.chapterTitle,
        steps: [step],
        firstStepIndex: i,
        lastStepIndex: i,
      });
    }
  }

  return groups;
}

export function getChapterIndexForStep(book: Book, stepIndex: number): number {
  const chapters = getBookChapters(book);
  const found = chapters.find(
    (ch) => stepIndex >= ch.firstStepIndex && stepIndex <= ch.lastStepIndex
  );
  return found ? found.chapterIndex : 0;
}

export function createInitialDailyConfig(
  enabled: boolean,
  initialUnlockedChapters = 1
): DailyReadingConfig {
  const today = getLocalDateKey();
  return {
    enabled,
    startedDate: today,
    unlockedChapterCount: Math.max(1, initialUnlockedChapters),
    lastUnlockDate: today,
    completedChapterIndices: [],
  };
}

/**
 * Advances daily chapter unlocks when a new calendar day arrives.
 * Unlocks 1 additional chapter per calendar day passed since lastUnlockDate,
 * capped at totalChapters, and auto-positions currentStepIndex on Today's Chapter
 * if the user had already finished yesterday's chapter.
 */
export function syncBookDailyProgress(book: Book, todayKey = getLocalDateKey()): Book {
  if (!book.dailyMode?.enabled) return book;

  const chapters = getBookChapters(book);
  const totalChapters = Math.max(1, chapters.length);
  const daysPassed = daysBetweenDateKeys(book.dailyMode.lastUnlockDate, todayKey);

  if (daysPassed <= 0) {
    return book;
  }

  const nextUnlocked = Math.min(
    totalChapters,
    book.dailyMode.unlockedChapterCount + daysPassed
  );

  // If the user finished their previous unlocked chapter, automatically resume at the newly unlocked Today's Chapter
  const currentChapterIdx = getChapterIndexForStep(book, book.currentStepIndex);
  const currentChapterDone =
    book.dailyMode.completedChapterIndices.includes(currentChapterIdx) ||
    (chapters[currentChapterIdx]?.steps.every((s) => book.completedStepIds.includes(s.id)) ?? false);

  let nextStepIndex = book.currentStepIndex;
  if (currentChapterDone && nextUnlocked > book.dailyMode.unlockedChapterCount) {
    const nextChapterToRead = chapters.find(
      (ch) =>
        ch.chapterIndex < nextUnlocked &&
        !book.dailyMode!.completedChapterIndices.includes(ch.chapterIndex) &&
        !ch.steps.every((s) => book.completedStepIds.includes(s.id))
    );
    if (nextChapterToRead) {
      nextStepIndex = nextChapterToRead.firstStepIndex;
    }
  }

  return {
    ...book,
    currentStepIndex: nextStepIndex,
    dailyMode: {
      ...book.dailyMode,
      unlockedChapterCount: nextUnlocked,
      lastUnlockDate: todayKey,
    },
  };
}

export function getDailySummary(book: Book): {
  enabled: boolean;
  totalChapters: number;
  unlockedChapters: number;
  completedChapters: number;
  dayNumber: number;
  todayChapterIndex: number;
  todayChapterNumber: number;
  todayChapterTitle: string;
  isTodayChapterCompleted: boolean;
  isBookFinished: boolean;
} {
  const chapters = getBookChapters(book);
  const totalChapters = Math.max(1, chapters.length);

  const isChapterDone = (ch: ChapterGroup) =>
    Boolean(book.dailyMode?.completedChapterIndices.includes(ch.chapterIndex)) ||
    ch.steps.every((s) => book.completedStepIds.includes(s.id));

  const completedChapters = chapters.filter(isChapterDone).length;
  const isBookFinished = totalChapters > 0 && completedChapters >= totalChapters;

  const enabled = Boolean(book.dailyMode?.enabled);
  const unlockedChapters = enabled
    ? Math.min(totalChapters, Math.max(1, book.dailyMode!.unlockedChapterCount))
    : totalChapters;

  // Today's Chapter is the first incomplete unlocked chapter, or the latest unlocked chapter if all unlocked are done
  const firstPendingUnlocked = chapters.find(
    (ch) => ch.chapterIndex < unlockedChapters && !isChapterDone(ch)
  );
  const todayChapter =
    firstPendingUnlocked || chapters[Math.min(unlockedChapters - 1, chapters.length - 1)] || chapters[0];

  const todayChapterIndex = todayChapter ? todayChapter.chapterIndex : 0;
  const isTodayChapterCompleted = todayChapter ? isChapterDone(todayChapter) : false;

  return {
    enabled,
    totalChapters,
    unlockedChapters,
    completedChapters,
    dayNumber: unlockedChapters,
    todayChapterIndex,
    todayChapterNumber: todayChapterIndex + 1,
    todayChapterTitle: todayChapter?.chapterTitle || "Chapter 1",
    isTodayChapterCompleted,
    isBookFinished,
  };
}
