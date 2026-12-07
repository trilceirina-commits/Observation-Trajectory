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
  focusIndicators: string[];
  lenses: LensId[];
  lessonText: string;
}

export interface LookFor {
  text: string; // something the principal can watch for
  why: string; // the moment in the lesson that makes it worth watching
  indicator: string;
}

export interface LookForResult {
  lookFors: LookFor[];
  notInPlan: string[];
}

export interface FeedbackBlock {
  indicator: string;
  claim: string;
  evidence: string[];
  impact: string;
  judgmentLevel: string; // one of the framework's levels, or "Not enough evidence"
  judgment: string;
}

export interface HighInferenceFlag {
  note: string;
  question: string;
}

export interface Feedback {
  blocks: FeedbackBlock[];
  flags: {
    thinEvidence: string[];
    highInference: HighInferenceFlag[];
    normsCheck: string[];
  };
  participationPattern: string;
  conference: {
    opening: string;
    points: string[];
    nextSteps: string[];
  };
}

export interface LookForRequest {
  setup: SetupInfo;
  file?: LessonFile;
}

export interface FeedbackRequest {
  setup: SetupInfo;
  lookFors: LookFor[];
  notes: string;
}
