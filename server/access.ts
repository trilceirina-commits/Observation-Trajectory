import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { codeEnded, codeStore, type CodeRecord } from "./codeStore.js";
import { serverFramework } from "./framework.js";

/**
 * Two kinds of access:
 * - Shared codes in the APP_ACCESS_CODES secret (comma separated), as before.
 * - Per-person codes made on the /admin page and stored in Supabase, with an
 *   end date, a write-up allowance, and usage counts.
 * A correct code sets a signed cookie. Nothing about the observation is stored.
 */
const COOKIE = "ot_access";
const ADMIN_COOKIE = "ot_admin";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const ADMIN_AGE_MS = 8 * 60 * 60 * 1000;

export const ACCESS_ENDED_MESSAGE =
  "This access code has ended. Thank you for trying Full Circle Observation! To keep going, email Trilce at trilce@thepichonamethod.com.";
export const STORAGE_UNAVAILABLE_MESSAGE = "Access is temporarily unavailable. Please try again in a moment.";

export class AccessEndedError extends Error {}

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set (16+ characters).");
  return s;
}

function codes(): string[] {
  return (process.env.APP_ACCESS_CODES ?? "").split(",").map(c => c.trim()).filter(Boolean);
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value.trim().toLowerCase()).digest();
}

/** True when the code is one of the shared codes in APP_ACCESS_CODES. */
export function codeMatches(input: string): boolean {
  const given = digest(input);
  let ok = false;
  for (const code of codes()) {
    if (timingSafeEqual(given, digest(code))) ok = true;
  }
  return ok;
}

/** Per-person codes ignore case, spaces, and dashes. */
export function hashPersonCode(code: string): string {
  return createHash("sha256").update(code.toUpperCase().replace(/[\s-]/g, "")).digest("hex");
}

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const PREFIX: Record<string, string> = { MA: "MA", NC: "NC", NATIONAL: "US" };

/** A code that's easy to read aloud and type, like NC-7KQM-X2PD. */
export function newPersonCode(framework: string): string {
  const pick = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${PREFIX[framework] ?? "FC"}-${pick()}-${pick()}`;
}

function mac(text: string): string {
  return createHmac("sha256", secret()).update(text).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function setCookie(res: Response, name: string, value: string, maxAge: number): void {
  res.cookie(name, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge,
    path: "/",
  });
}

type Token = { kind: "shared" } | { kind: "person"; id: string };

/** Reads and checks the signed access cookie. */
function readToken(req: Request): Token | null {
  const value = readCookie(req, COOKIE);
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length === 2) {
    const [exp, sig] = parts;
    const expires = Number(exp);
    if (!Number.isFinite(expires) || expires < Date.now() || !sig) return null;
    return safeEqual(sig, mac(`access:${expires}`)) ? { kind: "shared" } : null;
  }
  if (parts.length === 4 && parts[0] === "p") {
    const [, id, exp, sig] = parts;
    const expires = Number(exp);
    if (!Number.isFinite(expires) || expires < Date.now() || !sig || !/^[0-9a-f-]{36}$/.test(id)) return null;
    return safeEqual(sig, mac(`person:${serverFramework().id}:${id}:${expires}`)) ? { kind: "person", id } : null;
  }
  return null;
}

export function grantAccess(res: Response): void {
  const expires = Date.now() + MAX_AGE_MS;
  setCookie(res, COOKIE, `${expires}.${mac(`access:${expires}`)}`, MAX_AGE_MS);
}

export function grantPersonAccess(res: Response, record: CodeRecord): void {
  const expires = Math.min(Date.now() + MAX_AGE_MS, record.expiresAt.getTime());
  const value = `p.${record.id}.${expires}.${mac(`person:${record.framework}:${record.id}:${expires}`)}`;
  setCookie(res, COOKIE, value, Math.max(1000, expires - Date.now()));
}

export function clearAccess(res: Response): void {
  res.clearCookie(COOKIE, { path: "/" });
}

export type AccessState =
  | { state: "none" }
  | { state: "shared" }
  | { state: "person"; record: CodeRecord }
  | { state: "ended" };

/** Where this browser stands. Throws only if the code database can't be reached. */
export async function accessState(req: Request): Promise<AccessState> {
  const token = readToken(req);
  if (!token) return { state: "none" };
  if (token.kind === "shared") return { state: "shared" };
  const store = codeStore();
  if (!store) return { state: "none" };
  const record = await store.findById(token.id);
  if (!record || record.framework !== serverFramework().id) return { state: "ended" };
  return codeEnded(record) ? { state: "ended" } : { state: "person", record };
}

/** Sync check kept for simple callers: true only for a valid shared-code cookie. */
export function hasAccess(req: Request): boolean {
  return readToken(req)?.kind === "shared";
}

/** Guards the AI routes. Puts the per-person code id (if any) on res.locals.codeId. */
export async function requireAccess(req: Request, res: Response, next: NextFunction): Promise<void> {
  res.set("Cache-Control", "no-store");
  let current: AccessState;
  try {
    current = await accessState(req);
  } catch {
    console.log(JSON.stringify({ codes: "storage_unavailable" }));
    res.status(503).json({ error: STORAGE_UNAVAILABLE_MESSAGE });
    return;
  }
  if (current.state === "none") {
    res.status(401).json({ error: "Please enter your access code to continue." });
    return;
  }
  if (current.state === "ended") {
    res.status(403).json({ error: ACCESS_ENDED_MESSAGE, ended: true });
    return;
  }
  res.locals.codeId = current.state === "person" ? current.record.id : undefined;
  next();
}

// ---------- admin ----------

export function adminConfigured(): boolean {
  return (process.env.ADMIN_PASSWORD ?? "").length >= 8;
}

export function adminPasswordMatches(input: string): boolean {
  if (!adminConfigured()) return false;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(process.env.ADMIN_PASSWORD as string).digest();
  return timingSafeEqual(a, b);
}

export function grantAdmin(res: Response): void {
  const expires = Date.now() + ADMIN_AGE_MS;
  setCookie(res, ADMIN_COOKIE, `${expires}.${mac(`admin:${serverFramework().id}:${expires}`)}`, ADMIN_AGE_MS);
}

export function clearAdmin(res: Response): void {
  res.clearCookie(ADMIN_COOKIE, { path: "/" });
}

export function isAdmin(req: Request): boolean {
  if (!adminConfigured()) return false;
  const value = readCookie(req, ADMIN_COOKIE);
  if (!value) return false;
  const [exp, sig] = value.split(".");
  const expires = Number(exp);
  if (!Number.isFinite(expires) || expires < Date.now() || !sig) return false;
  return safeEqual(sig, mac(`admin:${serverFramework().id}:${expires}`));
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  res.set("Cache-Control", "no-store");
  if (isAdmin(req)) {
    next();
    return;
  }
  res.status(401).json({ error: "Please sign in to the admin page." });
}

/** Simple in-memory limiter keyed by IP. */
export function rateLimit(limit: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? "unknown";
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > limit) {
      res.status(429).json({ error: "Too many tries in a short time. Please wait a minute and try again." });
      return;
    }
    next();
  };
}
