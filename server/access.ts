import { createHmac, timingSafeEqual, createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

/**
 * Pilot access: one or more shared codes in the APP_ACCESS_CODES secret
 * (comma separated). A correct code sets a signed cookie for 30 days.
 * Nothing about the principal is stored on the server.
 */
const COOKIE = "ot_access";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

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

export function codeMatches(input: string): boolean {
  const given = digest(input);
  let ok = false;
  for (const code of codes()) {
    if (timingSafeEqual(given, digest(code))) ok = true;
  }
  return ok;
}

function sign(expires: number): string {
  const mac = createHmac("sha256", secret()).update(`access:${expires}`).digest("base64url");
  return `${expires}.${mac}`;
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

export function hasAccess(req: Request): boolean {
  const value = readCookie(req, COOKIE);
  if (!value) return false;
  const [expiresText, mac] = value.split(".");
  const expires = Number(expiresText);
  if (!Number.isFinite(expires) || expires < Date.now() || !mac) return false;
  const expected = Buffer.from(sign(expires));
  const actual = Buffer.from(value);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function grantAccess(res: Response): void {
  const expires = Date.now() + MAX_AGE_MS;
  res.cookie(COOKIE, sign(expires), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_MS,
    path: "/",
  });
}

export function clearAccess(res: Response): void {
  res.clearCookie(COOKIE, { path: "/" });
}

export function requireAccess(req: Request, res: Response, next: NextFunction): void {
  if (hasAccess(req)) {
    next();
    return;
  }
  res.status(401).json({ error: "Please enter your access code to continue." });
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
