import type {
  LensCard, NoteLine, PostDraft, PreAnalysis, SetupInfo, TallyRow,
} from "../../shared/types";
import { DEFAULT_INDICATORS } from "../../shared/dese";
import { LENSES } from "../../shared/lenses";

export const STEPS = [
  "Setup",
  "Pre-observation plan",
  "Pre-conference",
  "Observation notes",
  "Write-up draft",
  "Post-conference",
] as const;

export interface Observation {
  id: string;
  createdAt: string;
  updatedAt: string;
  step: number;
  setup: SetupInfo;
  lessonFileName: string;
  pre: PreAnalysis | null;
  selectedLookForIds: string[];
  preconferenceNotes: string;
  lensCard: LensCard | null;
  notes: NoteLine[];
  tally: TallyRow[];
  surprises: string;
  post: PostDraft | null;
  judgments: Record<string, string>;
  agreedNextSteps: string;
}

const KEY = "observation-trajectory:v1";

export function newId(): string {
  try {
    return crypto.randomUUID().slice(0, 8);
  } catch {
    return Math.random().toString(36).slice(2, 10);
  }
}

export function blankObservation(): Observation {
  const now = new Date().toISOString();
  return {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    step: 0,
    setup: {
      teacherLabel: "",
      grade: "",
      content: "",
      date: now.slice(0, 10),
      focusIndicators: [...DEFAULT_INDICATORS],
      practiceGoal: "",
      lenses: LENSES.filter(l => l.defaultOn).map(l => l.id),
      classContext: "",
      lessonText: "",
    },
    lessonFileName: "",
    pre: null,
    selectedLookForIds: [],
    preconferenceNotes: "",
    lensCard: null,
    notes: [],
    tally: [],
    surprises: "",
    post: null,
    judgments: {},
    agreedNextSteps: "",
  };
}

/** Everything stays in this browser. Storage can be unavailable, so every call is guarded. */
export function loadAll(): Observation[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as Observation[] : [];
  } catch {
    return [];
  }
}

export function saveAll(list: Observation[]): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}
