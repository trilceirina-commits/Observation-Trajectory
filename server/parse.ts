import type { Feedback, FeedbackBlock, LookForResult } from "../shared/types.js";
import { serverFramework } from "./framework.js";

/** Plain-text cleanup applied to every string the AI returns. */
export function clean(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/\*/g, "")
    .replace(/\s*—\s*/g, ", ")
    .replace(/\s*–\s*(?=[A-Za-z])/g, ", ")
    .replace(/,\s*,/g, ",")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function strings(value: unknown, max = 20): string[] {
  return list(value).map(clean).filter(Boolean).slice(0, max);
}

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function parseJsonText(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("NO_JSON");
  return JSON.parse(trimmed.slice(start, end + 1));
}

function indicatorOr(value: unknown, allowed: string[]): string {
  const v = clean(value).split(/\s/)[0].replace(/[.:,;]+$/, "").toUpperCase();
  return allowed.find(a => a.toUpperCase() === v) ?? allowed[0] ?? "";
}

export function parseLookFors(text: string, allowed: string[]): LookForResult {
  const raw = obj(parseJsonText(text));
  const lookFors = list(raw.lookFors).map(obj).map(l => ({
    text: clean(l.text),
    why: clean(l.why),
    indicator: indicatorOr(l.indicator, allowed),
  })).filter(l => l.text).slice(0, 6);
  if (!lookFors.length) throw new Error("EMPTY");
  return { lookFors, notInPlan: strings(raw.notInPlan, 3) };
}

export const NOT_ENOUGH = "Not enough evidence";

function level(value: unknown): string {
  const v = clean(value).toLowerCase();
  return serverFramework().levels.find(l => l.toLowerCase() === v) ?? NOT_ENOUGH;
}

export function parseFeedback(text: string, allowed: string[]): Feedback {
  const raw = obj(parseJsonText(text));
  const blocks: FeedbackBlock[] = list(raw.blocks).map(obj).map(b => ({
    indicator: indicatorOr(b.indicator, allowed),
    claim: clean(b.claim),
    evidence: strings(b.evidence, 6),
    impact: clean(b.impact),
    judgmentLevel: level(b.judgmentLevel),
    judgment: clean(b.judgment),
  }));
  if (!blocks.length) throw new Error("EMPTY");
  // Every focus indicator gets a block, in the chosen order.
  const ordered = allowed.map(code => blocks.find(b => b.indicator === code) ?? {
    indicator: code, claim: "", evidence: [], impact: "",
    judgmentLevel: NOT_ENOUGH,
    judgment: "The draft didn't cover this indicator. Try drafting again, or write it from your notes.",
  });
  const flags = obj(raw.flags);
  const conference = obj(raw.conference);
  return {
    blocks: ordered,
    flags: {
      thinEvidence: strings(flags.thinEvidence),
      highInference: list(flags.highInference).map(obj).map(h => ({
        note: clean(h.note), question: clean(h.question),
      })).filter(h => h.note),
      normsCheck: strings(flags.normsCheck),
    },
    participationPattern: clean(raw.participationPattern),
    conference: {
      opening: clean(conference.opening),
      points: strings(conference.points, 4),
      nextSteps: strings(conference.nextSteps, 3),
    },
  };
}
