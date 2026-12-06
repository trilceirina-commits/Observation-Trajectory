import type { Observation } from "./storage";
import { indicatorLabel } from "../../shared/dese";

/** Plain text for pasting into the district's evaluation template. */
export function feedbackText(obs: Observation): string {
  const f = obs.feedback;
  if (!f) return "";
  const s = obs.setup;
  const out: string[] = [];
  out.push(["Observation", s.teacherLabel, s.grade && `Grade ${s.grade}`, s.content].filter(Boolean).join(" | "));
  out.push("DRAFT for the principal to review and edit");
  out.push("");
  for (const b of f.blocks) {
    out.push(indicatorLabel(b.indicator));
    out.push(`Claim: ${b.claim}`);
    out.push("Evidence:");
    for (const e of b.evidence) out.push(`- ${e}`);
    out.push(`Impact: ${b.impact}`);
    out.push(`Judgment (${b.judgmentLevel}): ${b.judgment}`);
    out.push("");
  }
  out.push("Post-observation conference");
  out.push(`Opening question: ${f.conference.opening}`);
  for (const p of f.conference.points) out.push(`- ${p}`);
  if (f.conference.nextSteps.length) {
    out.push("Possible next steps:");
    for (const n of f.conference.nextSteps) out.push(`- ${n}`);
  }
  return out.join("\n").trim();
}
