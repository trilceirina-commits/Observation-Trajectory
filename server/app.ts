import express, { type Express, type Request, type Response } from "express";
import mammoth from "mammoth";
import { aiIsConfigured, generateJson, type AiFile, type Stage } from "./ai.js";
import {
  ACCESS_ENDED_MESSAGE, AccessEndedError, STORAGE_UNAVAILABLE_MESSAGE, accessState, adminConfigured, adminPasswordMatches,
  clearAccess, clearAdmin, codeMatches, grantAccess, grantAdmin, grantPersonAccess, hashPersonCode, isAdmin,
  newPersonCode, rateLimit, requireAccess, requireAdmin,
} from "./access.js";
import { codeEnded, codeStore, type CodeRecord } from "./codeStore.js";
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
    if (error instanceof AccessEndedError) {
      reply.error(403, ACCESS_ENDED_MESSAGE);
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

  app.get("/api/access", async (req, res) => {
    res.set("Cache-Control", "no-store");
    let state = "none";
    try {
      state = (await accessState(req)).state;
    } catch {
      state = "unavailable";
    }
    res.json({
      access: state === "shared" || state === "person",
      ended: state === "ended",
      message: state === "ended" ? ACCESS_ENDED_MESSAGE : state === "unavailable" ? STORAGE_UNAVAILABLE_MESSAGE : undefined,
      aiConfigured: aiIsConfigured(),
      framework: serverFramework().id,
    });
  });

  app.post("/api/access", rateLimit(10, 60_000), async (req, res) => {
    const code = typeof req.body?.code === "string" ? req.body.code.slice(0, 200) : "";
    if (code && codeMatches(code)) {
      grantAccess(res);
      res.json({ access: true });
      return;
    }
    const store = codeStore();
    if (code && store) {
      try {
        const record = await store.findByHash(serverFramework().id, hashPersonCode(code));
        if (record && codeEnded(record)) {
          res.status(403).json({ error: ACCESS_ENDED_MESSAGE });
          return;
        }
        if (record) {
          await store.touchSignIn(record.id);
          grantPersonAccess(res, record);
          res.json({ access: true });
          return;
        }
      } catch {
        console.log(JSON.stringify({ codes: "storage_unavailable" }));
        res.status(503).json({ error: STORAGE_UNAVAILABLE_MESSAGE });
        return;
      }
    }
    res.status(401).json({ error: "That code didn't work. Check it and try again." });
  });

  app.post("/api/access/sign-out", (_req, res) => {
    clearAccess(res);
    res.json({ access: false });
  });

  mountAdmin(app);

  const aiLimit = rateLimit(20, 60_000);

  app.post("/api/look-fors", requireAccess, aiLimit, (req, res) => handle(req, res, async () => {
    const body = (req.body ?? {}) as LookForRequest;
    const setup = checkSetup(body.setup);
    const { text, file } = await lessonFile(body.file);
    if (text) setup.lessonText = text;
    if (!file && !setup.lessonText.trim()) throw new InputError("Add the lesson, either as a file or pasted text.");
    const codeId = res.locals.codeId as string | undefined;
    if (codeId && !(await codeStore()?.touchLookFor(codeId))) throw new AccessEndedError();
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
    const codeId = res.locals.codeId as string | undefined;
    const store = codeStore();
    if (codeId && !(await store?.claimDraft(codeId))) throw new AccessEndedError();
    try {
      return await runStage("feedback", buildFeedbackPrompt(request), t => parseFeedback(t, setup.focusIndicators));
    } catch (error) {
      // A failed draft doesn't count against the person's allowance.
      if (codeId) await store?.refundDraft(codeId).catch(() => {});
      throw error;
    }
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

function codeView(r: CodeRecord) {
  return {
    id: r.id,
    label: r.label,
    codeHint: r.codeHint,
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
    draftLimit: r.draftLimit,
    draftsUsed: r.draftsUsed,
    lookForsUsed: r.lookForsUsed,
    signIns: r.signIns,
    firstUsedAt: r.firstUsedAt?.toISOString() ?? null,
    lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
    disabled: r.disabled,
    status: r.disabled ? "Turned off" : r.expiresAt.getTime() <= Date.now() ? "Ended" : r.draftsUsed >= r.draftLimit ? "Limit reached" : "Active",
  };
}

/** Admin page API: make, list, turn off, and delete per-person codes for this version. */
function mountAdmin(app: Express) {
  const DAY = 24 * 60 * 60 * 1000;
  const storeOr503 = (res: Response) => {
    const store = codeStore();
    if (!store) res.status(503).json({ error: "Per-person codes aren't set up yet. Add the SUPABASE_DATABASE_URL secret in Replit, then Republish." });
    return store;
  };
  const safe = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response) => {
    try {
      await fn(req, res);
    } catch {
      console.log(JSON.stringify({ codes: "admin_storage_unavailable" }));
      if (!res.headersSent) res.status(503).json({ error: STORAGE_UNAVAILABLE_MESSAGE });
    }
  };

  app.get("/api/admin/session", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({
      configured: adminConfigured(),
      storeConfigured: Boolean(codeStore()),
      signedIn: isAdmin(req),
      framework: serverFramework().id,
    });
  });

  app.post("/api/admin/login", rateLimit(10, 15 * 60_000), (req, res) => {
    if (!adminConfigured()) {
      res.status(503).json({ error: "The admin page isn't set up yet. Add an ADMIN_PASSWORD secret (8 or more characters) in Replit." });
      return;
    }
    const password = typeof req.body?.password === "string" ? req.body.password.slice(0, 200) : "";
    if (!adminPasswordMatches(password)) {
      res.status(401).json({ error: "That password didn't work." });
      return;
    }
    grantAdmin(res);
    res.json({ signedIn: true });
  });

  app.post("/api/admin/logout", (_req, res) => {
    clearAdmin(res);
    res.json({ signedIn: false });
  });

  app.get("/api/admin/codes", requireAdmin, safe(async (_req, res) => {
    const store = storeOr503(res);
    if (!store) return;
    res.json({ codes: (await store.list(serverFramework().id)).map(codeView) });
  }));

  app.post("/api/admin/codes", requireAdmin, safe(async (req, res) => {
    const store = storeOr503(res);
    if (!store) return;
    const label = typeof req.body?.label === "string" ? req.body.label.trim() : "";
    const limit = Number(req.body?.draftLimit ?? 15);
    const days = Number(req.body?.days ?? 21);
    if (!label || label.length > 160) {
      res.status(400).json({ error: "Add a label of up to 160 characters, like the person's name and district." });
      return;
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000) {
      res.status(400).json({ error: "The write-up limit needs to be a whole number from 1 to 10,000." });
      return;
    }
    if (!Number.isInteger(days) || days < 1 || days > 730) {
      res.status(400).json({ error: "The number of days needs to be a whole number from 1 to 730." });
      return;
    }
    const framework = serverFramework().id;
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = newPersonCode(framework);
      try {
        const record = await store.create({
          framework, hash: hashPersonCode(code), hint: code.slice(-4), label,
          expiresAt: new Date(Date.now() + days * DAY), draftLimit: limit,
        });
        res.status(201).json({ code, record: codeView(record) });
        return;
      } catch (error) {
        if (attempt === 2) throw error;
      }
    }
  }));

  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  app.post("/api/admin/codes/:id/disable", requireAdmin, safe(async (req, res) => {
    const store = storeOr503(res);
    if (!store) return;
    const id = String(req.params.id);
    const record = UUID.test(id) ? await store.disable(id) : null;
    if (!record || record.framework !== serverFramework().id) {
      res.status(404).json({ error: "That code wasn't found." });
      return;
    }
    res.json({ record: codeView(record) });
  }));

  app.post("/api/admin/codes/:id/delete", requireAdmin, safe(async (req, res) => {
    const store = storeOr503(res);
    if (!store) return;
    const id = String(req.params.id);
    const record = UUID.test(id) ? await store.findById(id) : null;
    if (!record || record.framework !== serverFramework().id) {
      res.status(404).json({ error: "That code wasn't found." });
      return;
    }
    await store.remove(id);
    res.json({ deleted: true });
  }));
}
