import express, { type Express, type Request, type Response } from "express";
import mammoth from "mammoth";
import { aiIsConfigured, generateJson, type AiFile, type Stage } from "./ai.js";
import { clearAccess, codeMatches, grantAccess, hasAccess, rateLimit, requireAccess } from "./access.js";
import { createReply } from "./reply.js";
import { buildFeedbackPrompt, buildLookForPrompt } from "./prompts.js";
import { parseFeedback, parseLookFors } from "./parse.js";
import { MAX_INDICATORS } from "../shared/frameworks.js";
import { serverFramework } from "./framework.js";
import { LENSES } from "../shared/lenses.js";
import type { FeedbackRequest, LensId, LookFor, LookForRequest, SetupInfo } from "../shared/types.js";

const MAX_TEXT = 60_000;
const MAX_NOTES = 80_000;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

class InputError extends Error {}

function str(value: unknown, max: number, field: string): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new InputError(`${field} must be text.`);
  if (value.length > max) throw new InputError(`${field} is too long.`);
  return value;
}

export function checkSetup(value: unknown): SetupInfo {
  const s = (value ?? {}) as Record<string, unknown>;
  const fw = serverFramework();
  const valid = new Set(fw.indicators.map(i => i.code));
  const focus = Array.isArray(s.focusIndicators) ? s.focusIndicators.filter((c): c is string => typeof c === "string" && valid.has(c)) : [];
  if (focus.length < 1 || focus.length > MAX_INDICATORS) {
    throw new InputError(`Choose between 1 and ${MAX_INDICATORS} focus ${fw.unitPlural}.`);
  }
  const lensIds = new Set(LENSES.map(l => l.id));
  const lenses = Array.isArray(s.lenses) ? s.lenses.filter((l): l is LensId => typeof l === "string" && lensIds.has(l as LensId)) : [];
  return {
    teacherLabel: str(s.teacherLabel, 120, "Teacher"),
    grade: str(s.grade, 60, "Grade"),
    content: str(s.content, 120, "Subject"),
    focusIndicators: [...new Set(focus)],
    lenses: [...new Set(lenses)],
    lessonText: str(s.lessonText, MAX_TEXT, "Lesson text"),
  };
}

async function lessonFile(file: LookForRequest["file"]): Promise<{ text?: string; file?: AiFile }> {
  if (!file) return {};
  if (typeof file.base64 !== "string" || typeof file.name !== "string") throw new InputError("The lesson file couldn't be read.");
  const bytes = Buffer.from(file.base64, "base64");
  if (bytes.length === 0) throw new InputError("The lesson file is empty.");
  if (bytes.length > MAX_FILE_BYTES) throw new InputError("The lesson file is over 10 MB. Try a smaller file or paste the text.");
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) {
    if (bytes.subarray(0, 4).toString() !== "%PDF") throw new InputError("That file doesn't look like a PDF.");
    return { file: { mimeType: "application/pdf", base64: file.base64 } };
  }
  if (name.endsWith(".docx")) {
    const { value } = await mammoth.extractRawText({ buffer: bytes });
    if (!value.trim()) throw new InputError("No text was found in that Word file.");
    return { text: value.slice(0, MAX_TEXT) };
  }
  if (name.endsWith(".txt") || name.endsWith(".md")) {
    return { text: bytes.toString("utf8").slice(0, MAX_TEXT) };
  }
  throw new InputError("Upload a PDF, a Word file (.docx), or a text file, or paste the lesson.");
}

function checkLookFors(value: unknown): LookFor[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 8).map(v => {
    const l = (v ?? {}) as Record<string, unknown>;
    return {
      text: str(l.text, 600, "Look-for"),
      why: str(l.why, 600, "Look-for"),
      indicator: str(l.indicator, 10, "Indicator"),
    };
  }).filter(l => l.text.trim());
}

/** Run one AI stage, retrying once if the answer can't be read. */
async function runStage<T>(stage: Stage, prompt: string, parse: (text: string) => T, file?: AiFile): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await generateJson(stage, prompt, file);
    try {
      return parse(text);
    } catch (error) {
      lastError = error;
      console.log(JSON.stringify({ ai: stage, retry: attempt === 0, reason: error instanceof Error ? error.message : "parse" }));
    }
  }
  throw lastError;
}

async function handle(req: Request, res: Response, work: () => Promise<unknown>) {
  const reply = createReply(req, res);
  try {
    const data = await work();
    if (!reply.closed) reply.success(data);
  } catch (error) {
    if (error instanceof InputError) {
      reply.error(400, error.message);
      return;
    }
    if (error instanceof Error && error.message === "AI_NOT_CONFIGURED") {
      reply.error(503, "The AI connection isn't set up yet. Add an AI key or integration in Replit, then try again.");
      return;
    }
    const status = (error as { status?: unknown })?.status;
    if (status === 429) {
      reply.error(503, "The AI service is busy or has reached its usage limit right now. Your notes are still here. Wait a few minutes and try again, and if it keeps happening, the AI account's limit may need to be raised.");
      return;
    }
    if (status === 401 || status === 403) {
      reply.error(503, "The AI connection was turned away. The key or integration may need to be reconnected in Replit.");
      return;
    }
    console.log(JSON.stringify({ error: error instanceof Error ? error.name : "unknown" }));
    reply.error(502, "That didn't come back the way it should. Your notes are still here. Let's try that again.");
  }
}

export function createApp(): Express {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.get("/api/healthz", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api", express.json({ limit: "15mb" }));

  app.get("/api/access", (req, res) => {
    res.json({ access: hasAccess(req), aiConfigured: aiIsConfigured(), framework: serverFramework().id });
  });

  app.post("/api/access", rateLimit(10, 60_000), (req, res) => {
    const code = typeof req.body?.code === "string" ? req.body.code : "";
    if (!code || !codeMatches(code)) {
      res.status(401).json({ error: "That code didn't work. Check it and try again." });
      return;
    }
    grantAccess(res);
    res.json({ access: true });
  });

  app.post("/api/access/sign-out", (_req, res) => {
    clearAccess(res);
    res.json({ access: false });
  });

  const aiLimit = rateLimit(20, 60_000);

  app.post("/api/look-fors", requireAccess, aiLimit, (req, res) => handle(req, res, async () => {
    const body = (req.body ?? {}) as LookForRequest;
    const setup = checkSetup(body.setup);
    const { text, file } = await lessonFile(body.file);
    if (text) setup.lessonText = text;
    if (!file && !setup.lessonText.trim()) throw new InputError("Add the lesson, either as a file or pasted text.");
    return runStage("lookFors", buildLookForPrompt(setup, Boolean(file)), t => parseLookFors(t, setup.focusIndicators), file);
  }));

  app.post("/api/feedback", requireAccess, aiLimit, (req, res) => handle(req, res, async () => {
    const body = (req.body ?? {}) as FeedbackRequest;
    const setup = checkSetup({ ...body.setup, lessonText: "" });
    const notes = str(body.notes, MAX_NOTES, "Notes");
    if (notes.replace(/\[[^\]]*\]/g, "").trim().length < 20) {
      throw new InputError("Add more observation notes before drafting feedback.");
    }
    const request: FeedbackRequest = { setup, lookFors: checkLookFors(body.lookFors), notes };
    return runStage("feedback", buildFeedbackPrompt(request), t => parseFeedback(t, setup.focusIndicators));
  }));

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found." });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
    const status = (error as { status?: number })?.status;
    if ((error as { type?: string })?.type === "entity.too.large") {
      res.status(413).json({ error: "That's too large to send. Try a smaller lesson file." });
      return;
    }
    if (res.headersSent) {
      res.end();
      return;
    }
    res.status(typeof status === "number" && status >= 400 && status < 600 ? status : 500)
      .json({ error: "The request could not be completed. Please try again." });
  });

  return app;
}
