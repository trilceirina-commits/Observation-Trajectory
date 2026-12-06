import type { Observation } from "./storage";
import { indicatorLabel } from "../../shared/dese";

/** Plain text for pasting into the district's evaluation template. */
export function writeupText(obs: Observation): string {
  const post = obs.post;
  if (!post) return "";
  const parts: string[] = [];
  for (const b of post.blocks) {
    parts.push(indicatorLabel(b.indicator));
    parts.push(`Claim: ${b.claim}`);
    parts.push("Evidence:");
    for (const e of b.evidence) parts.push(`- ${e}`);
    parts.push(`Impact: ${b.impact}`);
    parts.push(`Judgment: ${(obs.judgments[b.indicator] ?? "").trim() || "[Your judgment]"}`);
    parts.push("");
  }
  return parts.join("\n").trim();
}

export function conferenceText(obs: Observation): string {
  const c = obs.post?.conference;
  if (!c) return "";
  return [
    `Opening question: ${c.opening}`,
    "",
    "Conversation points:",
    ...c.points.map(p => `- ${p}`),
    "",
    "Possible next steps:",
    ...c.nextSteps.map(p => `- ${p}`),
    obs.agreedNextSteps.trim() ? `\nAgreed next steps:\n${obs.agreedNextSteps.trim()}` : "",
  ].join("\n").trim();
}
