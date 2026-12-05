export type ReadingTheme = "sepia" | "light" | "dark";
export type ExplanationLanguage = "bengali" | "english" | "hinglish";
export type AudioSource = "original" | "explanation" | "lesson";
export type VoiceEngine = "gemini" | "browser";
export type PlaybackSpeed = 0.75 | 1 | 1.25 | 1.5;

export interface BookStep {
  id: string;
  index: number;
  chapterTitle: string;
  title: string;
  text: string;
  wordCount: number;
}

export interface DailyReadingConfig {
  enabled: boolean;
  startedDate: string; // YYYY-MM-DD local date
  unlockedChapterCount: number; // 1-based count of unlocked chapters
  lastUnlockDate: string; // YYYY-MM-DD local date
  completedChapterIndices: number[]; // 0-based chapter indices completed
}

export interface Book {
  id: string;
  title: string;
  author: string;
  category: string;
  sourceType: "pdf" | "epub" | "txt" | "paste" | "sample";
  addedAt: number;
  steps: BookStep[];
  currentStepIndex: number;
  completedStepIds: string[];
  dailyMode?: DailyReadingConfig;
  isSample?: boolean;
}

export interface ExplanationStepItem {
  title: string;
  explanation: string;
}

export interface KeyTermItem {
  term: string;
  simpleMeaning: string;
}

export interface StepExplanation {
  greeting: string;
  summary: string;
  steps: ExplanationStepItem[];
  realLifeExample: string;
  keyTerms: KeyTermItem[];
  takeaway: string;
  language: ExplanationLanguage;
  generatedAt: number;
}

export interface ChapterLesson {
  chapterTitle: string;
  warmOpening: string;
  summaryPoints: string[];
  coreLessonTitle: string;
  coreLesson: string;
  reflectionPrompt: string;
  language: ExplanationLanguage;
  generatedAt: number;
}

export interface SavedNote {
  id: string;
  bookId: string;
  bookTitle: string;
  stepId: string;
  stepIndex: number;
  stepTitle: string;
  type: "bookmark" | "takeaway" | "note";
  content: string;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  createdAt: number;
  stepIndex: number;
}
