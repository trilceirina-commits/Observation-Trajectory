import type { LensId } from "./types.js";

export interface Lens {
  id: LensId;
  name: string;
  short: string; // shown under the toggle
  defaultOn: boolean;
}

export const LENSES: Lens[] = [
  { id: "voice", name: "Voice and Thinking", short: "Whose knowledge counts and who does the thinking and talking.", defaultOn: true },
  { id: "behavior", name: "Seen Through a Behavior Label", short: "Students who've been labeled or treated as behavior problems, and what happens around those moments.", defaultOn: true },
  { id: "mll", name: "Multilingual Learners", short: "Language demands as a question of access to the ideas.", defaultOn: false },
  { id: "swd", name: "Students with Disabilities (IEP and 504)", short: "Entry points, supports, and accommodations built into the design.", defaultOn: false },
  { id: "lbld", name: "Language-Based Learning Disabilities", short: "Dyslexia and related: how much depends on decoding, spelling, or writing.", defaultOn: false },
  { id: "beyondDone", name: "Beyond Done", short: "What students do when they finish early, and who finishes first.", defaultOn: false },
];

export function lensName(id: LensId): string {
  return LENSES.find(l => l.id === id)?.name ?? id;
}
