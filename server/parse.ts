import { randomUUID } from "node:crypto";
import type {
  DraftBlock, LensCard, LookFor, PostDraft, PreAnalysis,
} from "../shared/types.js";
import { LEVELS } from "../shared/dese.js";

/** Plain-text cleanup applied to every string the AI returns. */
export function clean(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/\*/g, "")
    // Em dashes: a spaced or unspaced dash between words becomes a comma.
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
  const v = clean(value).toUpperCase().split(/\s/)[0];
  return allowed.includes(v) ? v : allowed[0] ?? "";
}

export function parsePre(text: string, allowed: string[]): PreAnalysis {
  const raw = obj(parseJsonText(text));
  const result: PreAnalysis = {
    strengths: list(raw.strengths).map(obj).map(s => ({
      text: clean(s.text), indicator: indicatorOr(s.indicator, allowed),
    })).filter(s => s.text),
    gaps: list(raw.gaps).map(obj).map(g => ({
      moment: clean(g.moment), who: clean(g.who), why: clean(g.why), indicator: indicatorOr(g.indicator, allowed),
    })).filter(g => g.moment || g.why),
    lookFors: list(raw.lookFors).map(obj).map((l): LookFor => ({
      id: randomUUID().slice(0, 8),
      text: clean(l.text),
      indicator: indicatorOr(l.indicator, allowed),
      source: l.source === "gap" ? "gap" : "strength",
    })).filter(l => l.text),
    conferenceQuestions: strings(raw.conferenceQuestions, 8),
    reflectionPrompts: strings(raw.reflectionPrompts, 5),
    notInPlan: strings(raw.notInPlan, 8),
  };
  if (!result.strengths.length && !result.gaps.length && !result.lookFors.length) throw new Error("EMPTY");
  return result;
}

export function parseLensCard(text: string, selectedIds: string[], allowed: string[]): LensCard {
  const raw = obj(parseJsonText(text));
  const items = list(raw.lookFors).map(obj).map((l, i) => ({
    id: selectedIds.includes(clean(l.id)) ? clean(l.id) : selectedIds[i] ?? randomUUID().slice(0, 8),
    text: clean(l.text),
    indicator: indicatorOr(l.indicator, allowed),
  })).filter(l => l.text);
  if (!items.length) throw new Error("EMPTY");
  return {
    feedbackFocus: clean(raw.feedbackFocus),
    lookFors: items,
    reminder: clean(raw.reminder) || "Write what you see and hear, not what it means yet.",
  };
}

export function parsePost(text: string, allowed: string[]): PostDraft {
  const raw = obj(parseJsonText(text));
  const blocks: DraftBlock[] = list(raw.blocks).map(obj).map(b => {
    const byLevel = new Map(list(b.levelEvidence).map(obj).map(l => [clean(l.level).toLowerCase(), clean(l.evidence)]));
    return {
      indicator: indicatorOr(b.indicator, allowed),
      claim: clean(b.claim),
      evidence: strings(b.evidence, 6),
      impact: clean(b.impact),
      levelEvidence: LEVELS.map(level => ({
        level, evidence: byLevel.get(level.toLowerCase()) || "No evidence in the notes",
      })),
      notEnough: clean(b.notEnough),
    };
  });
  // Make sure every focus indicator has a block, in the chosen order.
  const ordered = allowed.map(code => blocks.find(b => b.indicator === code) ?? {
    indicator: code, claim: "", evidence: [], impact: "",
    levelEvidence: LEVELS.map(level => ({ level, evidence: "No evidence in the notes" })),
    notEnough: "The draft didn't include this indicator. Try drafting again, or write it from your notes.",
  });
  if (!blocks.length) throw new Error("EMPTY");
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
      redirectPattern: clean(flags.redirectPattern),
    },
    participationPattern: clean(raw.participationPattern),
    conference: {
      opening: clean(conference.opening),
      points: strings(conference.points, 4),
      nextSteps: strings(conference.nextSteps, 3),
    },
  };
}
