import type { Feedback, LookFor, SetupInfo } from "../../shared/types";
import { DEFAULT_INDICATORS } from "../../shared/dese";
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

const KEY = "observation-trajectory:current:v2";
const TEACHERS_KEY = "observation-trajectory:teachers";

export function blankObservation(keep?: Pick<SetupInfo, "focusIndicators" | "lenses">): Observation {
  return {
    setup: {
      teacherLabel: "",
      grade: "",
      content: "",
      focusIndicators: keep?.focusIndicators ?? [...DEFAULT_INDICATORS],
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
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Observation;
      if (parsed?.setup) return { ...blankObservation(), ...parsed };
    }
  } catch { /* fall through */ }
  return blankObservation();
}

export function saveCurrent(obs: Observation): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(obs));
    return true;
  } catch {
    return false;
  }
}

export function loadTeachers(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(TEACHERS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function rememberTeacher(label: string): string[] {
  const t = label.trim();
  const list = loadTeachers().filter(x => x !== t);
  const next = t ? [t, ...list].slice(0, 12) : list;
  try { window.localStorage.setItem(TEACHERS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function forgetTeacher(label: string): string[] {
  const next = loadTeachers().filter(x => x !== label);
  try { window.localStorage.setItem(TEACHERS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function timeStamp(d = new Date()): string {
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, "");
}
