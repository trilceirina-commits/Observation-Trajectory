import type { Feedback, LookFor, SetupInfo } from "../../shared/types";
import { fw } from "./framework";
import { LENSES } from "../../shared/lenses";

export interface Observation {
  setup: SetupInfo;
  lessonFileName: string;
  lookFors: LookFor[];
  notInPlan: string[];
  notes: string;
  feedback: Feedback | null;
  updatedAt: string;
}

// MA keeps its original keys so work already saved in the browser stays put.
const key = (base: string) => (fw().id === "MA" ? base : `${base}:${fw().id}`);
const currentKey = () => key("observation-trajectory:current:v2");
const teachersKey = () => key("observation-trajectory:teachers");

export function blankObservation(keep?: Pick<SetupInfo, "focusIndicators" | "lenses">): Observation {
  return {
    setup: {
      teacherLabel: "",
      grade: "",
      content: "",
      focusIndicators: keep?.focusIndicators ?? [...fw().defaults],
      lenses: keep?.lenses ?? LENSES.filter(l => l.defaultOn).map(l => l.id),
      lessonText: "",
    },
    lessonFileName: "",
    lookFors: [],
    notInPlan: [],
    notes: "",
    feedback: null,
    updatedAt: new Date().toISOString(),
  };
}

/** Everything stays in this browser. Storage can be unavailable, so every call is guarded. */
export function loadCurrent(): Observation {
  try {
    const raw = window.localStorage.getItem(currentKey());
    if (raw) {
      const parsed = JSON.parse(raw) as Observation;
      if (parsed?.setup) return { ...blankObservation(), ...parsed };
    }
  } catch { /* fall through */ }
  return blankObservation();
}

export function saveCurrent(obs: Observation): boolean {
  try {
    window.localStorage.setItem(currentKey(), JSON.stringify(obs));
    return true;
  } catch {
    return false;
  }
}

export function loadTeachers(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(teachersKey()) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function rememberTeacher(label: string): string[] {
  const t = label.trim();
  const list = loadTeachers().filter(x => x !== t);
  const next = t ? [t, ...list].slice(0, 12) : list;
  try { window.localStorage.setItem(teachersKey(), JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function forgetTeacher(label: string): string[] {
  const next = loadTeachers().filter(x => x !== label);
  try { window.localStorage.setItem(teachersKey(), JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function timeStamp(d = new Date()): string {
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, "");
}
