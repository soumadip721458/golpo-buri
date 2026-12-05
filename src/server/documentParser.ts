import JSZip from "jszip";
import { extractText } from "unpdf";

export interface ParsedStep {
  id: string;
  index: number;
  chapterTitle: string;
  title: string;
  text: string;
  wordCount: number;
}

export interface ParsedBookResult {
  title: string;
  author: string;
  sourceType: "pdf" | "epub" | "txt" | "paste";
  steps: ParsedStep[];
}

const HEADING_REGEX =
  /^(?:chapter\s+(?:\d+|[ivxlcdm]+)\b.*|part\s+(?:\d+|[ivxlcdm]+)\b.*|section\s+\d+\b.*|prologue\b.*|epilogue\b.*|introduction\b.*|conclusion\b.*|অধ্যায়\s*[\d০-৯]+.*|পরিচ্ছেদ\s*[\d০-৯]+.*|#{1,3}\s+.+)$/i;

function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

function cleanRawText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/([a-zA-Z])-\n([a-zA-Z])/g, "$1$2")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitLongParagraph(paragraph: string, maxWords: number): string[] {
  const sentences = paragraph
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) {
    return [paragraph];
  }

  const chunks: string[] = [];
  let current = "";
  let currentWords = 0;

  for (const sentence of sentences) {
    const sw = countWords(sentence);
    if (currentWords > 0 && currentWords + sw > maxWords) {
      chunks.push(current.trim());
      current = sentence;
      currentWords = sw;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
      currentWords += sw;
    }
  }
  if (current.trim()) {
    chunks.push(current.trim());
  }
  return chunks;
}

function deriveStepTitle(text: string, stepNum: number, chapterTitle: string): string {
  const firstSentence = text.split(/(?<=[.!?।])\s+/)[0]?.trim() || "";
  const words = firstSentence.replace(/^["'“‘(\[]+/, "").split(/\s+/).slice(0, 7).join(" ");
  if (words.length >= 12) {
    return words.replace(/[,;:\-]+$/, "") + (firstSentence.split(/\s+/).length > 7 ? "…" : "");
  }
  return `${chapterTitle} — Part ${stepNum}`;
}

export function splitTextIntoSteps(
  rawText: string,
  defaultChapterTitle = "Section 1",
  targetWords = 165
): ParsedStep[] {
  const cleaned = cleanRawText(rawText);
  if (!cleaned) return [];

  // Split by blank lines first; if text has no double newlines, split single newlines sensibly
  let rawBlocks = cleaned
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  if (rawBlocks.length === 1 && countWords(rawBlocks[0]) > targetWords * 1.4) {
    const singleLines = cleaned
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (singleLines.length > 1) {
      rawBlocks = singleLines;
    }
  }

  let currentChapter = defaultChapterTitle;
  const sections: Array<{ chapterTitle: string; paragraphs: string[] }> = [];
  let activeSection: { chapterTitle: string; paragraphs: string[] } = {
    chapterTitle: currentChapter,
    paragraphs: [],
  };

  for (const block of rawBlocks) {
    const singleLine = block.replace(/\n+/g, " ").trim();
    const isShortLine = singleLine.length < 110 && !/[.!?।]$/.test(singleLine);
    const matchesHeading =
      HEADING_REGEX.test(singleLine) ||
      (isShortLine &&
        /^[A-Z0-9\s:–—-]+$/.test(singleLine) &&
        singleLine.length >= 4 &&
        countWords(singleLine) <= 10);

    if (matchesHeading) {
      if (activeSection.paragraphs.length > 0) {
        sections.push(activeSection);
      }
      currentChapter = singleLine.replace(/^#{1,3}\s+/, "").trim();
      activeSection = { chapterTitle: currentChapter, paragraphs: [] };
    } else {
      const normalizedParagraph = block.replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim();
      if (normalizedParagraph) {
        activeSection.paragraphs.push(normalizedParagraph);
      }
    }
  }

  if (activeSection.paragraphs.length > 0) {
    sections.push(activeSection);
  }

  const steps: ParsedStep[] = [];
  let globalIndex = 0;

  for (const section of sections) {
    const expandedParagraphs: string[] = [];
    for (const para of section.paragraphs) {
      if (countWords(para) > targetWords * 1.45) {
        expandedParagraphs.push(...splitLongParagraph(para, targetWords));
      } else {
        expandedParagraphs.push(para);
      }
    }

    let buffer: string[] = [];
    let bufferWords = 0;
    let partInChapter = 0;

    const flush = () => {
      if (buffer.length === 0) return;
      partInChapter += 1;
      const stepText = buffer.join("\n\n");
      steps.push({
        id: `step-${globalIndex + 1}`,
        index: globalIndex,
        chapterTitle: section.chapterTitle,
        title:
          partInChapter === 1 && section.chapterTitle !== defaultChapterTitle
            ? section.chapterTitle
            : deriveStepTitle(stepText, partInChapter, section.chapterTitle),
        text: stepText,
        wordCount: countWords(stepText),
      });
      globalIndex += 1;
      buffer = [];
      bufferWords = 0;
    };

    for (const para of expandedParagraphs) {
      const pw = countWords(para);
      if (bufferWords > 0 && bufferWords + pw > targetWords * 1.25) {
        flush();
      }
      buffer.push(para);
      bufferWords += pw;
      if (bufferWords >= targetWords) {
        flush();
      }
    }
    flush();
  }

  // If the document had no explicit chapter headings and produced many steps,
  // group every 4 sequential steps into comfortable chapters for Daily 1-Chapter Mode.
  const uniqueChapters = new Set(steps.map((s) => s.chapterTitle));
  if (uniqueChapters.size === 1 && steps.length > 4 && defaultChapterTitle === "Chapter 1") {
    const STEPS_PER_AUTO_CHAPTER = 4;
    return steps.map((step, i) => ({
      ...step,
      chapterTitle: `Chapter ${Math.floor(i / STEPS_PER_AUTO_CHAPTER) + 1}`,
    }));
  }

  return steps;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/&hellip;/gi, "…")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&lsquo;|&rsquo;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function htmlToStructuredText(html: string): { heading?: string; text: string } {
  const withoutNoise = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<head[\s\S]*?<\/head>/gi, "");

  const hMatch = withoutNoise.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
  const heading = hMatch
    ? decodeHtmlEntities(hMatch[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
    : undefined;

  const textWithBreaks = withoutNoise
    .replace(/<\/(p|div|h[1-6]|li|blockquote|section|article|tr)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const decoded = decodeHtmlEntities(textWithBreaks)
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { heading, text: decoded };
}

function resolveRelativePath(baseDir: string, href: string): string {
  const cleanHref = decodeURIComponent(href.split("#")[0]);
  if (!baseDir) return cleanHref.replace(/^\//, "");
  const parts = `${baseDir}/${cleanHref}`.split("/");
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

async function parseEpub(buffer: Buffer, fallbackTitle: string): Promise<ParsedBookResult> {
  const zip = await JSZip.loadAsync(buffer);
  const containerFile = zip.file("META-INF/container.xml");
  let opfPath = "";

  if (containerFile) {
    const containerXml = await containerFile.async("string");
    const rootMatch = containerXml.match(/full-path=["']([^"']+)["']/i);
    if (rootMatch) opfPath = rootMatch[1];
  }

  if (!opfPath) {
    const opfEntry = Object.keys(zip.files).find((f) => f.toLowerCase().endsWith(".opf"));
    if (opfEntry) opfPath = opfEntry;
  }

  let title = fallbackTitle;
  let author = "Uploaded EPUB";
  const allSteps: ParsedStep[] = [];

  if (opfPath && zip.file(opfPath)) {
    const opfXml = await zip.file(opfPath)!.async("string");
    const opfDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/")) : "";

    const titleMatch = opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
    if (titleMatch) {
      const cleanedTitle = decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, "")).trim();
      if (cleanedTitle) title = cleanedTitle;
    }

    const authorMatch = opfXml.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
    if (authorMatch) {
      const cleanedAuthor = decodeHtmlEntities(authorMatch[1].replace(/<[^>]+>/g, "")).trim();
      if (cleanedAuthor) author = cleanedAuthor;
    }

    const manifest = new Map<string, { href: string; mediaType: string }>();
    const itemRegex = /<item\s+([^>]+?)\/?>/gi;
    let itemMatch: RegExpExecArray | null;
    while ((itemMatch = itemRegex.exec(opfXml)) !== null) {
      const attrs = itemMatch[1];
      const id = attrs.match(/id=["']([^"']+)["']/i)?.[1];
      const href = attrs.match(/href=["']([^"']+)["']/i)?.[1];
      const mediaType = attrs.match(/media-type=["']([^"']+)["']/i)?.[1] || "";
      if (id && href) {
        manifest.set(id, { href, mediaType });
      }
    }

    const spineIds: string[] = [];
    const itemrefRegex = /<itemref\s+([^>]+?)\/?>/gi;
    let refMatch: RegExpExecArray | null;
    while ((refMatch = itemrefRegex.exec(opfXml)) !== null) {
      const idref = refMatch[1].match(/idref=["']([^"']+)["']/i)?.[1];
      if (idref) spineIds.push(idref);
    }

    let chapterNum = 0;
    for (const idref of spineIds) {
      const item = manifest.get(idref);
      if (!item) continue;
      if (item.mediaType && !item.mediaType.includes("html")) continue;

      const filePath = resolveRelativePath(opfDir, item.href);
      const entry = zip.file(filePath);
      if (!entry) continue;

      const html = await entry.async("string");
      const { heading, text } = htmlToStructuredText(html);
      if (countWords(text) < 15) continue;

      chapterNum += 1;
      const chapterTitle = heading && heading.length < 90 ? heading : `Chapter ${chapterNum}`;
      const chapterSteps = splitTextIntoSteps(text, chapterTitle);
      for (const s of chapterSteps) {
        allSteps.push({
          ...s,
          id: `step-${allSteps.length + 1}`,
          index: allSteps.length,
        });
      }
    }
  }

  // Fallback: scan HTML files alphabetically if spine parsing yielded nothing
  if (allSteps.length === 0) {
    const htmlEntries = Object.keys(zip.files)
      .filter((name) => /\.(x?html?|htm)$/i.test(name) && !name.toLowerCase().includes("toc"))
      .sort();

    let chapterNum = 0;
    for (const path of htmlEntries) {
      const entry = zip.file(path);
      if (!entry) continue;
      const html = await entry.async("string");
      const { heading, text } = htmlToStructuredText(html);
      if (countWords(text) < 15) continue;
      chapterNum += 1;
      const chapterSteps = splitTextIntoSteps(text, heading || `Chapter ${chapterNum}`);
      for (const s of chapterSteps) {
        allSteps.push({
          ...s,
          id: `step-${allSteps.length + 1}`,
          index: allSteps.length,
        });
      }
    }
  }

  if (allSteps.length === 0) {
    throw new Error("No readable text chapters were found inside this EPUB file.");
  }

  return {
    title,
    author,
    sourceType: "epub",
    steps: allSteps,
  };
}

async function parsePdf(buffer: Buffer, fallbackTitle: string): Promise<ParsedBookResult> {
  const { text: pages } = await extractText(new Uint8Array(buffer), { mergePages: false });
  const pageList = Array.isArray(pages) ? pages : [String(pages || "")];
  const combinedText = pageList
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n\n");

  if (countWords(combinedText) < 5) {
    throw new Error(
      "Could not extract readable text from this PDF. It may be a scanned image-only PDF."
    );
  }

  const steps = splitTextIntoSteps(combinedText, "Chapter 1");
  return {
    title: fallbackTitle,
    author: "Uploaded PDF",
    sourceType: "pdf",
    steps,
  };
}

export async function parseUploadedFile(
  buffer: Buffer,
  originalName: string,
  mimeType: string
): Promise<ParsedBookResult> {
  const baseTitle =
    originalName
      .replace(/\.(pdf|epub|txt)$/i, "")
      .replace(/[_-]+/g, " ")
      .trim() || "Untitled Book";

  const lowerName = originalName.toLowerCase();

  if (lowerName.endsWith(".epub") || mimeType.includes("epub")) {
    return parseEpub(buffer, baseTitle);
  }

  if (lowerName.endsWith(".pdf") || mimeType.includes("pdf")) {
    return parsePdf(buffer, baseTitle);
  }

  // Default: plain text
  const rawText = buffer.toString("utf-8");
  const steps = splitTextIntoSteps(rawText, "Chapter 1");
  if (steps.length === 0) {
    throw new Error("The uploaded file appears to be empty.");
  }

  return {
    title: baseTitle,
    author: "Uploaded Text",
    sourceType: "txt",
    steps,
  };
}
