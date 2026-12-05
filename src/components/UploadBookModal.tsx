import React, { useRef, useState } from "react";
import { CalendarDays, FileText, Loader2, Upload, X } from "lucide-react";
import type { Book, BookStep } from "../types/book";
import { createInitialDailyConfig } from "../utils/chapters";
import { parseFileLocally, parsePastedTextLocally } from "../utils/localDocumentParser";

interface UploadBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBookCreated: (book: Book) => void;
}

interface ParseApiResponse {
  title: string;
  author: string;
  sourceType: "pdf" | "epub" | "txt" | "paste";
  steps: BookStep[];
  error?: string;
}

export function UploadBookModal({ isOpen, onClose, onBookCreated }: UploadBookModalProps) {
  const [mode, setMode] = useState<"upload" | "paste">("upload");
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteAuthor, setPasteAuthor] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [enableDailyMode, setEnableDailyMode] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const resetAndClose = () => {
    if (isProcessing) return;
    setError(null);
    setSelectedFile(null);
    onClose();
  };

  const buildBook = (data: ParseApiResponse): Book => ({
    id: `book-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: data.title,
    author: data.author,
    category:
      data.sourceType === "pdf"
        ? "PDF Document"
        : data.sourceType === "epub"
          ? "EPUB Book"
          : data.sourceType === "txt"
            ? "Text Document"
            : "Pasted Chapter",
    sourceType: data.sourceType,
    addedAt: Date.now(),
    steps: data.steps,
    currentStepIndex: 0,
    completedStepIds: [],
    dailyMode: createInitialDailyConfig(enableDailyMode, 1),
  });

  const handleFileUpload = async (file: File) => {
    setError(null);
    setIsProcessing(true);
    try {
      // Parse PDF, EPUB, and TXT locally in the browser for instant (<1s) loading with zero AI calls
      const parsed = await parseFileLocally(file);
      const newBook = buildBook(parsed);
      setSelectedFile(null);
      onBookCreated(newBook);
      onClose();
    } catch (localErr) {
      // Fallback to server parser only if browser PDF/EPUB parsing hits an edge case
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/parse-file", { method: "POST", body: formData });
        const data = (await res.json().catch(() => ({}))) as ParseApiResponse;
        if (!res.ok || !data.steps) {
          throw new Error(data.error || (localErr instanceof Error ? localErr.message : "Could not read this file."));
        }
        const newBook = buildBook(data);
        setSelectedFile(null);
        onBookCreated(newBook);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to parse file.");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pasteText.trim().length < 20) {
      setError("Please paste at least a short paragraph so Golpo Buri can break it into reading steps.");
      return;
    }

    setIsProcessing(true);
    try {
      // Instant local chunking without network delay
      const parsed = parsePastedTextLocally(pasteText, pasteTitle, pasteAuthor);
      const newBook = buildBook(parsed);
      setPasteTitle("");
      setPasteAuthor("");
      setPasteText("");
      onBookCreated(newBook);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process pasted text.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setSelectedFile(file);
      setError(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(18, 14, 11, 0.56)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border p-6 sm:p-7"
        style={{
          backgroundColor: "var(--gb-surface)",
          borderColor: "var(--gb-border)",
          boxShadow: "var(--gb-shadow)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="upload-modal-title"
              className="font-serif-book text-2xl font-semibold tracking-tight"
              style={{ color: "var(--gb-ink)" }}
            >
              Add a Book or Chapter
            </h2>
            <p className="mt-1 text-sm" style={{ color: "var(--gb-ink-muted)" }}>
              Golpo Buri will neatly divide your document into calm, sequential reading steps.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer"
            style={{ color: "var(--gb-ink-muted)" }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Segmented Control */}
        <div
          className="mt-5 grid grid-cols-2 gap-1 rounded-xl p-1"
          style={{ backgroundColor: "var(--gb-surface-muted)" }}
        >
          <button
            type="button"
            onClick={() => {
              setMode("upload");
              setError(null);
            }}
            className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: mode === "upload" ? "var(--gb-surface)" : "transparent",
              color: mode === "upload" ? "var(--gb-ink)" : "var(--gb-ink-muted)",
              boxShadow: mode === "upload" ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
            }}
          >
            <Upload className="h-4 w-4" />
            <span>Upload File</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("paste");
              setError(null);
            }}
            className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: mode === "paste" ? "var(--gb-surface)" : "transparent",
              color: mode === "paste" ? "var(--gb-ink)" : "var(--gb-ink-muted)",
              boxShadow: mode === "paste" ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
            }}
          >
            <FileText className="h-4 w-4" />
            <span>Paste Text</span>
          </button>
        </div>

        {/* Daily 1-Chapter Paced Reading Mode Toggle */}
        <div
          className="mt-4 flex items-center justify-between gap-4 rounded-xl border px-4 py-3"
          style={{
            backgroundColor: "var(--gb-canvas)",
            borderColor: enableDailyMode ? "var(--gb-accent)" : "var(--gb-border)",
          }}
        >
          <div className="flex items-start gap-2.5">
            <CalendarDays
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: enableDailyMode ? "var(--gb-accent)" : "var(--gb-ink-muted)" }}
            />
            <div>
              <p className="text-xs font-semibold" style={{ color: "var(--gb-ink)" }}>
                Daily 1-Chapter Mode
              </p>
              <p className="mt-0.5 text-xs leading-snug" style={{ color: "var(--gb-ink-muted)" }}>
                Unlock one calm chapter per day as Today&rsquo;s Chapter and auto-save on My
                Bookshelf.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enableDailyMode}
            aria-label="Toggle Daily 1-Chapter Mode"
            onClick={() => setEnableDailyMode((prev) => !prev)}
            className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer"
            style={{
              backgroundColor: enableDailyMode ? "var(--gb-accent)" : "var(--gb-border-strong)",
            }}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                enableDailyMode ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Upload Tab */}
        {mode === "upload" ? (
          <div className="mt-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors cursor-pointer"
              style={{
                borderColor: isDragging ? "var(--gb-accent)" : "var(--gb-border-strong)",
                backgroundColor: isDragging ? "var(--gb-accent-soft)" : "var(--gb-canvas)",
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.epub,.txt,application/pdf,application/epub+zip,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setSelectedFile(file);
                    setError(null);
                  }
                }}
              />
              <div
                className="flex h-12 w-12 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: "var(--gb-surface)",
                  borderColor: "var(--gb-border)",
                  color: "var(--gb-accent)",
                }}
              >
                <Upload className="h-5 w-5" />
              </div>

              {selectedFile ? (
                <div className="mt-3">
                  <p className="text-sm font-semibold" style={{ color: "var(--gb-ink)" }}>
                    {selectedFile.name}
                  </p>
                  <p className="mt-1 text-xs tabular-nums" style={{ color: "var(--gb-ink-muted)" }}>
                    {(selectedFile.size / 1024).toFixed(1)} KB · Click to change file
                  </p>
                </div>
              ) : (
                <div className="mt-3">
                  <p className="text-sm font-medium" style={{ color: "var(--gb-ink)" }}>
                    Drop your PDF, EPUB, or TXT file here, or browse
                  </p>
                  <p className="mt-1 text-xs" style={{ color: "var(--gb-ink-muted)" }}>
                    Supports textbooks, novels, research papers, and plain notes up to 25 MB
                  </p>
                </div>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="mt-3 rounded-lg border px-3.5 py-2.5 text-sm"
                style={{
                  borderColor: "var(--gb-accent)",
                  backgroundColor: "var(--gb-accent-soft)",
                  color: "var(--gb-ink)",
                }}
              >
                {error}
              </p>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={resetAndClose}
                disabled={isProcessing}
                className="min-h-[40px] rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer"
                style={{ color: "var(--gb-ink-secondary)" }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedFile || isProcessing}
                onClick={() => selectedFile && handleFileUpload(selectedFile)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-5 py-2 text-sm font-medium transition-colors disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: "var(--gb-accent)",
                  color: "var(--gb-accent-ink)",
                }}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Preparing Steps…</span>
                  </>
                ) : (
                  <span>Open in Reader</span>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* Paste Text Tab */
          <form onSubmit={handlePasteSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="paste-title"
                  className="block text-xs font-medium mb-1.5"
                  style={{ color: "var(--gb-ink-secondary)" }}
                >
                  Title
                </label>
                <input
                  id="paste-title"
                  type="text"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  placeholder="e.g., Chapter 4: Photosynthesis"
                  className="w-full rounded-lg border px-3.5 py-2 text-sm focus:outline-none"
                  style={{
                    backgroundColor: "var(--gb-canvas)",
                    borderColor: "var(--gb-border)",
                    color: "var(--gb-ink)",
                  }}
                />
              </div>
              <div>
                <label
                  htmlFor="paste-author"
                  className="block text-xs font-medium mb-1.5"
                  style={{ color: "var(--gb-ink-secondary)" }}
                >
                  Author or Subject (optional)
                </label>
                <input
                  id="paste-author"
                  type="text"
                  value={pasteAuthor}
                  onChange={(e) => setPasteAuthor(e.target.value)}
                  placeholder="e.g., Biology Class 11"
                  className="w-full rounded-lg border px-3.5 py-2 text-sm focus:outline-none"
                  style={{
                    backgroundColor: "var(--gb-canvas)",
                    borderColor: "var(--gb-border)",
                    color: "var(--gb-ink)",
                  }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="paste-body"
                className="block text-xs font-medium mb-1.5"
                style={{ color: "var(--gb-ink-secondary)" }}
              >
                Paste Book Text, Article, or Study Notes
              </label>
              <textarea
                id="paste-body"
                rows={7}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Paste one or more paragraphs or chapters here. Golpo Buri will automatically split long text into comfortable, sequential steps..."
                className="w-full rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed focus:outline-none"
                style={{
                  backgroundColor: "var(--gb-canvas)",
                  borderColor: "var(--gb-border)",
                  color: "var(--gb-ink)",
                }}
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border px-3.5 py-2.5 text-sm"
                style={{
                  borderColor: "var(--gb-accent)",
                  backgroundColor: "var(--gb-accent-soft)",
                  color: "var(--gb-ink)",
                }}
              >
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={resetAndClose}
                disabled={isProcessing}
                className="min-h-[40px] rounded-lg px-4 py-2 text-sm font-medium cursor-pointer"
                style={{ color: "var(--gb-ink-secondary)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isProcessing || pasteText.trim().length === 0}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-5 py-2 text-sm font-medium transition-colors disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: "var(--gb-accent)",
                  color: "var(--gb-accent-ink)",
                }}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Organizing Steps…</span>
                  </>
                ) : (
                  <span>Start Reading</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
