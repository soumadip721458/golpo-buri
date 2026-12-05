import type { ChapterLesson, StepExplanation } from "../types/book";

export interface SpokenChunk {
  text: string;
  pauseAfterMs: number;
  isParagraphEnd: boolean;
}

export interface ParagraphSentence {
  globalIndex: number;
  paragraphIndex: number;
  text: string;
  pauseAfterMs: number;
  isParagraphEnd: boolean;
}

export interface ExplanationSpokenItem {
  globalIndex: number;
  sectionKey: string;
  text: string;
  pauseAfterMs: number;
  isParagraphEnd: boolean;
}

const ABBREVIATION_PLACEHOLDER = "___DOT___";
const ABBREVIATIONS = /\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|Fig|No|Ch)\./gi;

/**
 * Computes natural human storytelling pause duration after a sentence:
 * - Paragraph / section break: 900ms
 * - Question (?) or Exclamation (!): 550ms
 * - Full stop (.) or Bengali dari (।): 480ms
 */
export function computeSentencePauseMs(sentence: string, isParagraphEnd: boolean): number {
  if (isParagraphEnd) return 900;
  const trimmed = sentence.trim().replace(/["'”’)\]]+$/, "");
  if (/[?!]$/.test(trimmed)) return 550;
  return 480;
}

/**
 * Splits a single sentence into comma/semicolon/em-dash clauses for Browser Web Speech fallback,
 * enabling deliberate 250ms pauses at commas while keeping sentence highlighting unified.
 */
export function splitSentenceAtCommas(sentence: string): string[] {
  const parts = sentence
    .split(/(?<=[,;—–])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [sentence.trim()];
}

export function splitParagraphIntoSentences(paragraph: string): string[] {
  const trimmed = paragraph.trim();
  if (!trimmed) return [];

  const protectedText = trimmed.replace(
    ABBREVIATIONS,
    (match) => match.slice(0, -1) + ABBREVIATION_PLACEHOLDER
  );

  // Split reliably after English sentence punctuation (.!?) or Bengali dari (।),
  // handling optional closing quotes/brackets and whitespace or line breaks.
  const rawParts = protectedText
    .split(/(?<=[.!?।]["'”’)\]]*)(?:\s+|\n+)|(?<=।)(?=[^\s"'”’)\]])/)
    .map((s) => s.replace(new RegExp(ABBREVIATION_PLACEHOLDER, "g"), ".").trim())
    .filter(Boolean);

  return rawParts.length > 0 ? rawParts : [trimmed];
}

export function splitTextIntoParagraphSentences(text: string): {
  paragraphs: ParagraphSentence[][];
  flat: ParagraphSentence[];
} {
  const rawParagraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const paragraphs: ParagraphSentence[][] = [];
  const flat: ParagraphSentence[] = [];
  let globalIndex = 0;

  rawParagraphs.forEach((para, paragraphIndex) => {
    const sentences = splitParagraphIntoSentences(para);
    const items: ParagraphSentence[] = sentences.map((sentenceText, sIdx) => {
      const isParagraphEnd = sIdx === sentences.length - 1;
      const item: ParagraphSentence = {
        globalIndex,
        paragraphIndex,
        text: sentenceText,
        isParagraphEnd,
        pauseAfterMs: computeSentencePauseMs(sentenceText, isParagraphEnd),
      };
      flat.push(item);
      globalIndex += 1;
      return item;
    });
    paragraphs.push(items);
  });

  return { paragraphs, flat };
}

export function buildExplanationSpokenItems(
  explanation: StepExplanation | null
): ExplanationSpokenItem[] {
  if (!explanation) return [];

  const items: ExplanationSpokenItem[] = [];
  let idx = 0;

  const pushBlock = (sectionKey: string, text: string) => {
    const sentences = splitParagraphIntoSentences(text);
    sentences.forEach((sentence, sIdx) => {
      const isParagraphEnd = sIdx === sentences.length - 1;
      items.push({
        globalIndex: idx,
        sectionKey,
        text: sentence,
        isParagraphEnd,
        pauseAfterMs: computeSentencePauseMs(sentence, isParagraphEnd),
      });
      idx += 1;
    });
  };

  if (explanation.greeting) pushBlock("greeting", explanation.greeting);
  if (explanation.summary) pushBlock("summary", explanation.summary);

  explanation.steps.forEach((step, i) => {
    pushBlock(`step-${i}`, `${step.title}. ${step.explanation}`);
  });

  if (explanation.realLifeExample) {
    pushBlock("example", explanation.realLifeExample);
  }

  if (explanation.takeaway) {
    pushBlock("takeaway", explanation.takeaway);
  }

  return items;
}

export function buildChapterLessonSpokenItems(
  lesson: ChapterLesson | null
): ExplanationSpokenItem[] {
  if (!lesson) return [];

  const items: ExplanationSpokenItem[] = [];
  let idx = 0;

  const pushBlock = (sectionKey: string, text: string) => {
    const sentences = splitParagraphIntoSentences(text);
    sentences.forEach((sentence, sIdx) => {
      const isParagraphEnd = sIdx === sentences.length - 1;
      items.push({
        globalIndex: idx,
        sectionKey,
        text: sentence,
        isParagraphEnd,
        pauseAfterMs: computeSentencePauseMs(sentence, isParagraphEnd),
      });
      idx += 1;
    });
  };

  if (lesson.warmOpening) pushBlock("opening", lesson.warmOpening);

  lesson.summaryPoints.forEach((point, i) => {
    pushBlock(`summary-${i}`, point);
  });

  if (lesson.coreLessonTitle) pushBlock("lesson-title", lesson.coreLessonTitle);
  if (lesson.coreLesson) pushBlock("lesson-body", lesson.coreLesson);
  if (lesson.reflectionPrompt) pushBlock("reflection", lesson.reflectionPrompt);

  return items;
}
