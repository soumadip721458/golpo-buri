import type {
  ExplanationLanguage,
  ExplanationStepItem,
  KeyTermItem,
  StepExplanation,
} from "../types/book";

type SectionName = "GREETING" | "SUMMARY" | "STEPS" | "EXAMPLE" | "TERMS" | "TAKEAWAY";

const SECTION_TAG_RE = /\[(GREETING|SUMMARY|STEPS|EXAMPLE|TERMS|TAKEAWAY)\]/gi;

function stripMarkdownBold(text: string): string {
  return text.replace(/\*\*(.*?)\*\*/g, "$1").replace(/__(.*?)__/g, "$1").trim();
}

function cleanPartialTrailingTag(text: string): string {
  // Prevent half-streamed tags like "[SUM" or "[STE" from flashing at the end of the live output
  return text.replace(/\[[A-Za-z]{0,10}$/, "").trim();
}

function parseBulletLines(rawBlock: string): Array<{ head: string; body: string }> {
  const lines = rawBlock
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: Array<{ head: string; body: string }> = [];

  for (const line of lines) {
    const cleaned = line.replace(/^(?:[-*•]+|\d+[.)])\s*/, "").trim();
    if (!cleaned) continue;

    // Split on first colon or Bengali/standard dash separator
    const colonIdx = cleaned.indexOf(":");
    if (colonIdx > 0 && colonIdx < 90) {
      const head = stripMarkdownBold(cleaned.slice(0, colonIdx));
      const body = stripMarkdownBold(cleaned.slice(colonIdx + 1));
      items.push({ head, body });
    } else {
      const dashMatch = cleaned.match(/^(.{2,75}?)\s+[—–-]\s+(.+)$/);
      if (dashMatch) {
        items.push({
          head: stripMarkdownBold(dashMatch[1]),
          body: stripMarkdownBold(dashMatch[2]),
        });
      } else {
        items.push({
          head: stripMarkdownBold(cleaned),
          body: "",
        });
      }
    }
  }

  return items;
}

/**
 * Incrementally parses Golpo Buri's streamed tagged explanation into a StepExplanation
 * so the UI renders every word smoothly as it arrives.
 */
export function parseStreamingExplanation(
  rawText: string,
  language: ExplanationLanguage
): StepExplanation {
  const cleanedRaw = rawText
    .replace(/^```(?:[a-zA-Z]*)?\s*/g, "")
    .replace(/```$/g, "");

  const sections: Partial<Record<SectionName, string>> = {};
  const matches = Array.from(cleanedRaw.matchAll(SECTION_TAG_RE));

  if (matches.length === 0) {
    const fallbackText = cleanPartialTrailingTag(stripMarkdownBold(cleanedRaw));
    return {
      greeting: "",
      summary: fallbackText,
      steps: [],
      realLifeExample: "",
      keyTerms: [],
      takeaway: "",
      language,
      generatedAt: Date.now(),
    };
  }

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const tag = match[1].toUpperCase() as SectionName;
    const contentStart = (match.index ?? 0) + match[0].length;
    const contentEnd = i + 1 < matches.length ? (matches[i + 1].index ?? cleanedRaw.length) : cleanedRaw.length;
    const rawSlice = cleanedRaw.slice(contentStart, contentEnd);
    const cleanedSlice = i === matches.length - 1 ? cleanPartialTrailingTag(rawSlice) : rawSlice.trim();
    sections[tag] = cleanedSlice;
  }

  const parsedSteps: ExplanationStepItem[] = sections.STEPS
    ? parseBulletLines(sections.STEPS).map((item) => ({
        title: item.head,
        explanation: item.body,
      }))
    : [];

  const parsedTerms: KeyTermItem[] = sections.TERMS
    ? parseBulletLines(sections.TERMS).map((item) => ({
        term: item.head,
        simpleMeaning: item.body,
      }))
    : [];

  return {
    greeting: stripMarkdownBold(sections.GREETING || ""),
    summary: stripMarkdownBold(sections.SUMMARY || ""),
    steps: parsedSteps,
    realLifeExample: stripMarkdownBold(sections.EXAMPLE || ""),
    keyTerms: parsedTerms,
    takeaway: stripMarkdownBold(sections.TAKEAWAY || ""),
    language,
    generatedAt: Date.now(),
  };
}

export function hasAnyExplanationContent(exp: StepExplanation | null): boolean {
  if (!exp) return false;
  return Boolean(
    exp.greeting.trim() ||
      exp.summary.trim() ||
      exp.steps.length > 0 ||
      exp.realLifeExample.trim() ||
      exp.keyTerms.length > 0 ||
      exp.takeaway.trim()
  );
}
