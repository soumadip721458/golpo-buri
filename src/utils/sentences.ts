import type { ChapterLesson, StepExplanation } from "../types/book";

export interface ParagraphSentence {
  globalIndex: number;
  paragraphIndex: number;
  text: string;
}

export interface ExplanationSpokenItem {
  globalIndex: number;
  sectionKey: string;
  text: string;
}

const ABBREVIATION_PLACEHOLDER = "___DOT___";
const ABBREVIATIONS = /\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|Fig|No|Ch)\./gi;

export function splitParagraphIntoSentences(paragraph: string): string[] {
  const trimmed = paragraph.trim();
  if (!trimmed) return [];

  const protectedText = trimmed.replace(
    ABBREVIATIONS,
    (match) => match.slice(0, -1) + ABBREVIATION_PLACEHOLDER
  );

  // Split after English sentence-ending punctuation or Bengali danda (।)
  const rawParts = protectedText
    .split(/(?<=[.!?।]["'”’)\]]*)\s+/)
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
    const items: ParagraphSentence[] = sentences.map((sentenceText) => {
      const item: ParagraphSentence = {
        globalIndex,
        paragraphIndex,
        text: sentenceText,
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
    for (const sentence of sentences) {
      items.push({
        globalIndex: idx,
        sectionKey,
        text: sentence,
      });
      idx += 1;
    }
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
    for (const sentence of sentences) {
      items.push({
        globalIndex: idx,
        sectionKey,
        text: sentence,
      });
      idx += 1;
    }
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
