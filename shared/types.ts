// Shapes shared by the browser and the server.

export type LensId = "mll" | "swd" | "lbld" | "behavior" | "beyondDone" | "voice";

export interface LessonFile {
  name: string;
  mimeType: string;
  base64: string;
}

export interface SetupInfo {
  teacherLabel: string;
  grade: string;
  content: string;
  date: string;
  focusIndicators: string[];
  practiceGoal: string;
  lenses: LensId[];
  classContext: string;
  lessonText: string;
}

export interface Strength {
  text: string;
  indicator: string;
}

export interface Gap {
  moment: string;
  who: string;
  why: string;
  indicator: string;
}

export interface LookFor {
  id: string;
  text: string;
  indicator: string;
  source: "strength" | "gap";
}

export interface PreAnalysis {
  strengths: Strength[];
  gaps: Gap[];
  lookFors: LookFor[];
  conferenceQuestions: string[];
  reflectionPrompts: string[];
  notInPlan: string[];
}

export interface LensCardItem {
  id: string;
  text: string;
  indicator: string;
}

export interface LensCard {
  feedbackFocus: string;
  lookFors: LensCardItem[];
  reminder: string;
}

export interface NoteLine {
  id: string;
  time: string; // ISO timestamp
  text: string;
  tags: string[]; // lens card item ids
}

export interface TallyRow {
  id: string;
  label: string; // initials or seat number only
  calledOn: number;
  talk: number;
  redirected: number;
  redirectNotes: string[];
}

export interface LevelEvidence {
  level: string;
  evidence: string;
}

export interface DraftBlock {
  indicator: string;
  claim: string;
  evidence: string[];
  impact: string;
  levelEvidence: LevelEvidence[];
  notEnough: string;
}

export interface HighInferenceFlag {
  note: string;
  question: string;
}

export interface PostDraft {
  blocks: DraftBlock[];
  flags: {
    thinEvidence: string[];
    highInference: HighInferenceFlag[];
    normsCheck: string[];
    redirectPattern: string;
  };
  participationPattern: string;
  conference: {
    opening: string;
    points: string[];
    nextSteps: string[];
  };
}

export interface PreRequest {
  setup: SetupInfo;
  file?: LessonFile;
}

export interface LensCardRequest {
  setup: SetupInfo;
  selected: LookFor[];
  preconferenceNotes: string;
}

export interface PostRequest {
  setup: SetupInfo;
  pre: PreAnalysis | null;
  lensCard: LensCard | null;
  preconferenceNotes: string;
  notes: NoteLine[];
  tally: TallyRow[];
  surprises: string;
}
