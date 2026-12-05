import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { parseUploadedFile, splitTextIntoSteps } from "./src/server/documentParser.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

// Primary Gemini client for Golpo Buri explanations & doubt-solving chat
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS (speechMetadata / speechConfig require v1beta)
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

type ExplanationLanguage = "bengali" | "english" | "hinglish";

function getLanguageDirective(language: ExplanationLanguage): string {
  switch (language) {
    case "bengali":
      return (
        "Write EVERY field exclusively in warm, natural, everyday simple Bengali (সহজ ও মিষ্টি বাংলা, Bengali script). " +
        "Use familiar spoken-style Bengali like a loving grandmother telling a story on a quiet evening (avoid overly stiff or archaic Sadhu-bhasha). " +
        "Keep technical terms clear by giving the easy Bengali meaning right beside them."
      );
    case "hinglish":
      return (
        "Write EVERY field in warm, natural Hinglish (conversational Hindi written in Latin/English script mixed naturally with everyday English words, e.g., 'Dekho beta, iska matlab bahut simple hai...'). " +
        "Keep it super friendly, clear, and relatable for Indian students and readers."
      );
    case "english":
    default:
      return (
        "Write EVERY field in warm, gentle, crystal-clear everyday English that even a curious beginner can understand effortlessly. " +
        "Avoid jargon unless you immediately unpack it with a familiar analogy."
      );
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      // Don't retry client errors (400, 401, 403, 404)
      if (status && status >= 400 && status < 500 && status !== 429) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string };
  const rawMessage = e?.message || "An unexpected AI service error occurred.";
  if (rawMessage.includes("API_KEY_INVALID") || e?.status === 403) {
    return {
      status: 403,
      message: "Gemini API key is missing or invalid. Please check your API key in Settings > Secrets.",
    };
  }
  if (rawMessage.includes("RESOURCE_EXHAUSTED") || e?.status === 429) {
    return {
      status: 429,
      message: "Golpo Buri is catching her breath (rate limit reached). Please wait a moment and try again.",
    };
  }
  return {
    status: e?.status && e.status >= 400 && e.status < 600 ? e.status : 500,
    message: rawMessage,
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "10mb" }));

  // 1. Upload & Parse Book (PDF, EPUB, TXT)
  app.post("/api/parse-file", upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "Please choose a PDF, EPUB, or TXT file to upload." });
      }
      const allowedExt = /\.(pdf|epub|txt)$/i;
      if (!allowedExt.test(req.file.originalname)) {
        return res.status(400).json({ error: "Unsupported file type. Please upload a PDF, EPUB, or TXT file." });
      }
      const parsed = await parseUploadedFile(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype
      );
      return res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to parse the uploaded document.";
      return res.status(400).json({ error: message });
    }
  });

  // 2. Parse Raw Pasted Text into Clean Sequential Steps
  app.post("/api/parse-text", (req, res) => {
    try {
      const { title, author, text } = req.body as {
        title?: string;
        author?: string;
        text?: string;
      };
      if (!text || typeof text !== "string" || text.trim().length < 15) {
        return res.status(400).json({ error: "Please paste at least a short paragraph of text." });
      }
      const steps = splitTextIntoSteps(text, "Chapter 1");
      if (steps.length === 0) {
        return res.status(400).json({ error: "Could not find readable text to split into steps." });
      }
      return res.json({
        title: (title || "").trim() || "Pasted Reading Notes",
        author: (author || "").trim() || "Personal Paste",
        sourceType: "paste" as const,
        steps,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to process pasted text.";
      return res.status(400).json({ error: message });
    }
  });

  // 3. Golpo Buri Step-by-Step Simplified Explanation
  app.post("/api/explain", async (req, res) => {
    try {
      const { bookTitle, chapterTitle, stepText, language = "english" } = req.body as {
        bookTitle?: string;
        chapterTitle?: string;
        stepText?: string;
        language?: ExplanationLanguage;
      };

      if (!stepText || typeof stepText !== "string" || !stepText.trim()) {
        return res.status(400).json({ error: "Passage text is required for explanation." });
      }

      const validLang: ExplanationLanguage =
        language === "bengali" || language === "hinglish" || language === "english"
          ? language
          : "english";

      const systemInstruction =
        "You are Golpo Buri (গল্প বুড়ি), a gentle, wise, affectionate storyteller and study companion. " +
        "Your gift is making even the trickiest book passages, scientific ideas, or classic literature feel as cozy, clear, and memorable as a bedtime story. " +
        "Break down the passage into simple step-by-step bullet points, give one vivid relatable real-life everyday example, explain tricky words simply, and end with one memorable takeaway. " +
        "Keep sentences crisp and pleasant to read aloud. " +
        getLanguageDirective(validLang);

      const prompt = `Book: "${bookTitle || "Untitled Book"}"\nSection: "${chapterTitle || "Passage"}"\n\nPassage to explain simply:\n"""\n${stepText.slice(0, 6000)}\n"""`;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                greeting: {
                  type: Type.STRING,
                  description: "A warm 1-sentence opening from Golpo Buri inviting the reader in.",
                },
                summary: {
                  type: Type.STRING,
                  description: "A 1-2 sentence plain-language summary of what this passage is really saying.",
                },
                steps: {
                  type: Type.ARRAY,
                  description: "3 to 5 clear, sequential, beginner-friendly step-by-step bullet points.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: {
                        type: Type.STRING,
                        description: "Short, gentle 3-6 word heading for this step.",
                      },
                      explanation: {
                        type: Type.STRING,
                        description: "Simple 1-2 sentence explanation of this point.",
                      },
                    },
                    required: ["title", "explanation"],
                  },
                },
                realLifeExample: {
                  type: Type.STRING,
                  description: "One relatable everyday real-life example or analogy (2-3 sentences).",
                },
                keyTerms: {
                  type: Type.ARRAY,
                  description: "2 to 4 unfamiliar or important terms from the passage explained super simply.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      term: { type: Type.STRING },
                      simpleMeaning: { type: Type.STRING },
                    },
                    required: ["term", "simpleMeaning"],
                  },
                },
                takeaway: {
                  type: Type.STRING,
                  description: "One crisp, memorable takeaway sentence worth bookmarking.",
                },
              },
              required: ["greeting", "summary", "steps", "realLifeExample", "keyTerms", "takeaway"],
            },
          },
        })
      );

      const jsonStr = (response.text ?? "").trim();
      if (!jsonStr) {
        return res.status(502).json({ error: "Golpo Buri returned an empty explanation. Please try again." });
      }
      const explanation = JSON.parse(jsonStr);
      return res.json({ explanation, language: validLang });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Ask Golpo Buri Doubt-Solving Sidebar Chat
  app.post("/api/chat", async (req, res) => {
    try {
      const {
        bookTitle,
        chapterTitle,
        stepText,
        language = "english",
        history = [],
        message,
      } = req.body as {
        bookTitle?: string;
        chapterTitle?: string;
        stepText?: string;
        language?: ExplanationLanguage;
        history?: Array<{ role: "user" | "model"; text: string }>;
        message?: string;
      };

      if (!message || typeof message !== "string" || !message.trim()) {
        return res.status(400).json({ error: "Please enter a question for Golpo Buri." });
      }

      const validLang: ExplanationLanguage =
        language === "bengali" || language === "hinglish" || language === "english"
          ? language
          : "english";

      const systemInstruction =
        "You are Golpo Buri (গল্প বুড়ি), a warm, wise storyteller and patient study companion answering a reader's follow-up doubt about the exact page they are reading right now. " +
        "Keep answers friendly, clear, concise (around 60-150 words unless they ask for a quiz or detailed breakdown), and use relatable real-life examples whenever helpful. " +
        "Stay grounded in the current passage provided below, and never invent facts about the book that contradict the text.\n\n" +
        `Language rule: ${getLanguageDirective(validLang)}\n\n` +
        `Current Book: "${bookTitle || "Untitled"}"\n` +
        `Current Section: "${chapterTitle || "Passage"}"\n` +
        `Current Passage:\n"""\n${(stepText || "").slice(0, 5000)}\n"""`;

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-10)
            .filter((m) => m && (m.role === "user" || m.role === "model") && typeof m.text === "string" && m.text.trim())
            .map((m) => ({
              role: m.role,
              parts: [{ text: m.text.slice(0, 2000) }],
            }))
        : [];

      const contents = [
        ...safeHistory,
        { role: "user" as const, parts: [{ text: message.trim().slice(0, 2000) }] },
      ];

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const reply = (response.text ?? "").trim();
      if (!reply) {
        return res.status(502).json({ error: "Golpo Buri could not formulate a reply. Please try again." });
      }
      return res.json({ reply });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4b. Chapter Summary & Core Lesson ("What We Learned from This Chapter")
  app.post("/api/chapter-lesson", async (req, res) => {
    try {
      const { bookTitle, chapterTitle, chapterText, language = "english" } = req.body as {
        bookTitle?: string;
        chapterTitle?: string;
        chapterText?: string;
        language?: ExplanationLanguage;
      };

      if (!chapterText || typeof chapterText !== "string" || !chapterText.trim()) {
        return res.status(400).json({ error: "Chapter text is required to generate a lesson summary." });
      }

      const validLang: ExplanationLanguage =
        language === "bengali" || language === "hinglish" || language === "english"
          ? language
          : "english";

      const systemInstruction =
        "You are Golpo Buri (গল্প বুড়ি), a warm, loving, wise grandmother storyteller wrapping up a finished chapter with your reader. " +
        "Your goal is to warmly summarize the entire chapter in 3 to 5 short, crystal-clear bullet points, and then clearly illuminate the core moral, life lesson, or big key takeaway from the story or study chapter. " +
        "Make it heartwarming, thoughtful, easy to understand, and pleasant to listen to aloud. " +
        getLanguageDirective(validLang);

      const prompt = `Book: "${bookTitle || "Untitled Book"}"\nFinished Chapter: "${chapterTitle || "Chapter"}"\n\nFull Chapter Content:\n"""\n${chapterText.slice(0, 14000)}\n"""`;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                warmOpening: {
                  type: Type.STRING,
                  description: "A warm 1-sentence celebratory closing greeting from Golpo Buri for finishing the chapter.",
                },
                summaryPoints: {
                  type: Type.ARRAY,
                  description: "3 to 5 short, easy, memorable summary points covering the entire chapter.",
                  items: { type: Type.STRING },
                },
                coreLessonTitle: {
                  type: Type.STRING,
                  description: "A short, heartfelt 3-7 word title capturing the core moral, life lesson, or key takeaway.",
                },
                coreLesson: {
                  type: Type.STRING,
                  description: "A clear, warm 2-4 sentence explanation of the core moral, life lesson, or central takeaway learned from this chapter.",
                },
                reflectionPrompt: {
                  type: Type.STRING,
                  description: "One gentle question inviting the reader to reflect on how this lesson connects to their own life or learning.",
                },
              },
              required: [
                "warmOpening",
                "summaryPoints",
                "coreLessonTitle",
                "coreLesson",
                "reflectionPrompt",
              ],
            },
          },
        })
      );

      const jsonStr = (response.text ?? "").trim();
      if (!jsonStr) {
        return res.status(502).json({ error: "Golpo Buri returned an empty chapter lesson. Please try again." });
      }
      const lesson = JSON.parse(jsonStr);
      return res.json({ lesson, language: validLang });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5. Natural Text-to-Speech via Gemini 3.8 Flash Lite TTS
  app.post("/api/tts", async (req, res) => {
    try {
      const { text, mode = "explanation" } = req.body as {
        text?: string;
        mode?: "original" | "explanation" | "lesson";
      };

      if (!text || typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Text is required for speech synthesis." });
      }

      const trimmedText = text.trim().slice(0, 1200);
      const hasDialogue = /["“”‘’]/.test(trimmedText);
      const isQuestion = /\?["'”’)\]]*$/.test(trimmedText);
      const isExclamation = /!["'”’)\]]*$/.test(trimmedText);
      const hasCommas = /[,;—–]/.test(trimmedText);

      const basePersona =
        "Warm, affectionate elderly Bengali grandmother storyteller (Golpo Buri) with a soothing, expressive female voice—never monotone or robotic";

      const cadenceCues = [
        "Narrate with natural human storytelling rhythm and gentle musical intonation.",
        hasCommas
          ? "Take a deliberate, natural 250ms breath pause at every comma, semicolon, or dash."
          : "Speak with unhurried, cozy bedside-story phrasing.",
        hasDialogue
          ? "Bring spoken dialogue to life with tender character expression and subtle vocal warmth."
          : "Soften your voice gently on emotional or reflective lines.",
        isQuestion
          ? "Lift your pitch softly and curiously at the question mark."
          : isExclamation
            ? "Add warm, gentle wonder and expressive emphasis to the exclamation."
            : "Settle smoothly and warmly at the end of the sentence.",
      ];

      const modeNuance =
        mode === "lesson"
          ? "Share this chapter moral lovingly and thoughtfully as a cherished life lesson."
          : mode === "explanation"
            ? "Explain patiently and lovingly as if guiding a curious grandchild."
            : "Read this story line with vivid literary warmth and calm emotion.";

      const style = `${basePersona}. ${modeNuance} ${cadenceCues.join(" ")}`;

      const response = await withRetry(() =>
        ttsAi.models.generateContent({
          model: "gemini-3.8-flash-lite-tts",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: trimmedText,
                  speechMetadata: { style },
                },
              ],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                // Locked warm female storyteller voice for Golpo Buri
                prebuiltVoiceConfig: { voiceName: "Kore" },
              },
            },
          },
        })
      );

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        return res.status(502).json({ error: "No audio data was returned from the voice synthesizer." });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType: "audio/wav",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5b. Progressive Word-by-Word Streaming Explanation (SSE)
  app.post("/api/explain-stream", async (req, res) => {
    const { bookTitle, chapterTitle, stepText, language = "english" } = req.body as {
      bookTitle?: string;
      chapterTitle?: string;
      stepText?: string;
      language?: ExplanationLanguage;
    };

    if (!stepText || typeof stepText !== "string" || !stepText.trim()) {
      return res.status(400).json({ error: "Passage text is required for explanation." });
    }

    const validLang: ExplanationLanguage =
      language === "bengali" || language === "hinglish" || language === "english"
        ? language
        : "english";

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const systemInstruction =
        "You are Golpo Buri (গল্প বুড়ি), a gentle, wise, affectionate storyteller and study companion. " +
        "Break down the passage into simple step-by-step points with one relatable real-life example, simple meanings for tricky words, and one memorable takeaway. " +
        "Respond immediately using EXACTLY these section tags on their own lines so the reader can read word-by-word as you speak:\n" +
        "[GREETING]\n<1 warm welcoming sentence>\n" +
        "[SUMMARY]\n<1-2 plain sentences explaining the core idea>\n" +
        "[STEPS]\n- <Short Step Title>: <Simple 1-2 sentence explanation>\n(write 3 to 4 concise bullet points)\n" +
        "[EXAMPLE]\n<2-3 sentences with a relatable everyday real-life example>\n" +
        "[TERMS]\n- <Term>: <Simple everyday meaning>\n(write 2 to 3 key terms)\n" +
        "[TAKEAWAY]\n<1 memorable takeaway sentence>\n\n" +
        "Keep every line crisp, warm, and natural to read aloud. Do NOT wrap output in code fences. " +
        getLanguageDirective(validLang);

      const prompt = `Book: "${bookTitle || "Untitled Book"}"\nSection: "${chapterTitle || "Passage"}"\n\nPassage:\n"""\n${stepText.slice(0, 6000)}\n"""`;

      const stream = await ai.models.generateContentStream({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          sendEvent({ chunk: text });
        }
      }

      sendEvent({ done: true, language: validLang });
      res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      sendEvent({ error: formatted.message });
      res.end();
    }
  });

  // 5c. Low-Latency Streaming Gemini TTS (Raw 24kHz 16-bit LE PCM chunks via SSE)
  app.post("/api/tts-stream", async (req, res) => {
    const { text, mode = "explanation" } = req.body as {
      text?: string;
      mode?: "original" | "explanation" | "lesson";
    };

    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Text is required for speech synthesis." });
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const trimmedText = text.trim().slice(0, 1200);
      const hasDialogue = /["“”‘’]/.test(trimmedText);
      const isQuestion = /\?["'”’)\]]*$/.test(trimmedText);
      const isExclamation = /!["'”’)\]]*$/.test(trimmedText);
      const hasCommas = /[,;—–]/.test(trimmedText);

      const basePersona =
        "Warm, affectionate elderly Bengali grandmother storyteller (Golpo Buri) with a soothing, expressive female voice—never monotone or robotic";
      const cadence = [
        "Narrate with natural human storytelling rhythm and gentle intonation.",
        hasCommas ? "Take a natural 250ms breath pause at every comma or dash." : "",
        hasDialogue ? "Add tender vocal warmth for spoken dialogue." : "Soften on emotional lines.",
        isQuestion
          ? "Lift your pitch gently at the question mark."
          : isExclamation
            ? "Deliver with warm storytelling wonder."
            : "",
      ]
        .filter(Boolean)
        .join(" ");

      const modeNuance =
        mode === "lesson"
          ? "Share this chapter moral lovingly as a cherished life lesson."
          : mode === "explanation"
            ? "Explain patiently as if guiding a curious grandchild."
            : "Read this story sentence with warm literary expression.";

      const responseStream = await ttsAi.models.generateContentStream({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: trimmedText,
                speechMetadata: { style: `${basePersona}. ${modeNuance} ${cadence}` },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Kore" },
            },
          },
        },
      });

      for await (const chunk of responseStream) {
        const pcmBase64 = chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (pcmBase64) {
          sendEvent({ pcm: pcmBase64 });
        }
      }

      sendEvent({ done: true });
      res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      sendEvent({ error: formatted.message });
      res.end();
    }
  });

  // Mount Vite dev middleware or serve production static files
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Golpo Buri server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start Golpo Buri server:", err);
  process.exit(1);
});
