import type { LensCardRequest, LensId, PostRequest, SetupInfo } from "../shared/types.js";
import { indicatorLabel, LEVELS } from "../shared/dese.js";
import { lensName } from "../shared/lenses.js";

// Lens guidance is shared by the pre- and post-observation prompts.
const LENS_GUIDANCE: Record<LensId, string> = {
  voice:
    "Voice and Thinking: look at who does the thinking and talking, whose experiences and knowledge show up in the content and examples, and how students are grouped.",
  mll:
    "Multilingual Learners: treat language demands as a question of access to the ideas, never as a question of whether students can grasp them. Notice supports like visuals, sentence frames, partner talk before whole-group sharing, and room for home languages.",
  swd:
    "Students with Disabilities (IEP and 504): look at entry points, supports, and whether accommodations show up in the design and not only as an add-on.",
  lbld:
    "Language-Based Learning Disabilities (dyslexia and related): look at how much of the lesson depends on decoding, reading fluency, spelling, or written output, and whether students can get to the ideas and show what they know another way (text read aloud or available as audio, partner reading, oral responses, graphic organizers, extra time). Spelling and handwriting shouldn't stand in for understanding of the content.",
  behavior:
    "Seen Through a Behavior Label: look at the moments most likely to bring up behavior (long waits, transitions, public reading or answering, tasks without an entry point, unclear directions) and at how students get back into the learning afterward. Describe behavior as something that happens in a context, never as who a student is. A label the principal already knows can shape what they notice, so name that gently where it matters. Never repeat a label as a description of a student.",
  beyondDone:
    "Beyond Done: look at what students do when they finish early. Notice whether it's more of the same work, a privilege or reward for speed, or something meaningful that builds on the learning and connects to classmates or community, and whether the same students tend to finish first or last. Describe early finishers as a pattern, never as individuals.",
};

const STYLE_RULES = `Writing rules:
- Plain language a busy principal can use right away. Warm, direct, and specific to this lesson.
- Use DESE indicator codes and names exactly as written (for example "II-A Instruction").
- Don't name scholars or frameworks. Don't invent details that aren't in the material you were given.
- Never frame students, families, or languages through deficits. Name design features and conditions instead.
- No markdown, no asterisks, no bold, no em dashes, no emojis.
- Return only valid JSON in exactly the shape described. No text before or after it.`;

function lensBlock(lenses: LensId[]): string {
  if (lenses.length === 0) return "Lenses on: none.";
  return "Lenses on, with guidance for each:\n" + lenses.map(id => `- ${LENS_GUIDANCE[id]}`).join("\n");
}

function setupBlock(s: SetupInfo): string {
  return [
    `Grade: ${s.grade || "not given"}`,
    `Content area: ${s.content || "not given"}`,
    `Focus indicators: ${s.focusIndicators.map(indicatorLabel).join("; ")}`,
    `Teacher's professional practice goal: ${s.practiceGoal.trim() || "not given"}`,
    `Class context: ${s.classContext.trim() || "not given"}`,
  ].join("\n");
}

export function buildPrePrompt(setup: SetupInfo, hasFile: boolean): string {
  const lesson = hasFile
    ? "The lesson is in the attached file."
    : `Lesson:\n"""\n${setup.lessonText}\n"""`;
  return `You are supporting a Massachusetts school principal who is preparing to observe a teacher's lesson as part of the educator evaluation cycle. The district uses the DESE Model Classroom Teacher Rubric (June 2024) as written. Your job is to help the principal walk in prepared and curious. You are not evaluating the teacher, and you never assign a rubric level.

${setupBlock(setup)}

${lensBlock(setup.lenses)}

${lesson}

Read the lesson closely and return JSON with these keys:

"strengths": 3 to 5 items, each {"text": the specific move in the lesson and why it helps students learn, "indicator": the focus indicator code it connects to}.
"gaps": 3 to 5 items, each {"moment": the moment in the lesson, "who": which students it could affect, using only the lenses that are on, "why": why, framed as a feature of the lesson design or the system around it, "indicator": the focus indicator code}.
"lookFors": one item per strength and per gap, each {"text": an observable teacher or student action, in low-inference language, that would show this moment going well or not, starting with a verb the principal can watch for, like "Notice..." or "Listen for...", "indicator": code, "source": "strength" or "gap"}.
"conferenceQuestions": 4 to 6 open, curious questions for the pre-observation conference, specific to this lesson, so the teacher can explain their thinking. No yes or no questions and no questions that suggest the answer.
"reflectionPrompts": exactly 3 short prompts the principal can send the teacher ahead of time. One asks which students the teacher is most curious about during this lesson and why.
"notInPlan": things that matter for the lenses but aren't in the lesson plan (like how groups are formed or what early finishers do). Each one short. Empty list if nothing is missing.

Use only these indicator codes: ${setup.focusIndicators.join(", ")}.

${STYLE_RULES}`;
}

export function buildLensCardPrompt(req: LensCardRequest): string {
  const items = req.selected.map(l => `- [${l.id}] ${l.text} (${l.indicator})`).join("\n");
  return `Turn a principal's chosen look-fors into a lens card they will glance at during a classroom observation.

Chosen look-fors, each with an id in brackets:
${items}

Pre-conference notes (may be blank):
"""
${req.preconferenceNotes.trim() || "none"}
"""

Return JSON with these keys:
"feedbackFocus": one line naming what the teacher said they want feedback on, if the pre-conference notes include it. Empty string if they don't.
"lookFors": one item per chosen look-for, in the same order, each {"id": the same id, "text": one line, starting with a verb the principal can watch for, adjusted if the pre-conference notes change what to watch, "indicator": the code}. Keep every line under 20 words.
"reminder": "Write what you see and hear, not what it means yet."

${STYLE_RULES}`;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
}

export function buildPostPrompt(req: PostRequest): string {
  const { setup } = req;
  const tags = new Map((req.lensCard?.lookFors ?? []).map(l => [l.id, l.text]));
  const notes = req.notes.length
    ? req.notes.map(n => {
      const tagText = n.tags.map(t => tags.get(t)).filter(Boolean).join(" | ");
      return `[${formatTime(n.time)}] ${n.text}${tagText ? `  (tagged: ${tagText})` : ""}`;
    }).join("\n")
    : "No notes.";
  const tally = req.tally.length
    ? req.tally.map(r => {
      const redirects = r.redirectNotes.filter(Boolean);
      return `- Student ${r.label}: called on ${r.calledOn}, spoke in partner or group talk ${r.talk}, redirected ${r.redirected}${redirects.length ? `; redirect notes: ${redirects.join(" / ")}` : ""}`;
    }).join("\n")
    : "No tally kept.";
  const pre = req.pre
    ? JSON.stringify({ strengths: req.pre.strengths, gaps: req.pre.gaps }, null, 1)
    : "No pre-observation analysis.";
  const card = req.lensCard
    ? req.lensCard.lookFors.map(l => `- ${l.text} (${l.indicator})`).join("\n")
    : "No lens card.";

  return `You are helping a Massachusetts principal draft an observation write-up using the claim, evidence, impact, judgment structure from the Skillful Leader approach, aligned to the DESE Model Classroom Teacher Rubric (June 2024). The principal will edit everything and owns every judgment. You never assign or suggest a rubric level.

${setupBlock(setup)}

${lensBlock(setup.lenses)}

Pre-observation analysis:
${pre}

Lens card:
${card}

Pre-conference notes:
"""
${req.preconferenceNotes.trim() || "none"}
"""

Timestamped observation notes (student identifiers are initials or seat numbers only):
"""
${notes}
"""

Participation tally:
${tally}

What surprised the principal:
"""
${req.surprises.trim() || "nothing noted"}
"""

Return JSON with these keys:

"blocks": one item per focus indicator (${setup.focusIndicators.join(", ")}), in that order, each:
  {"indicator": the code,
   "claim": one or two sentences naming a specific, observable pattern in the teacher's practice. Where the lenses apply, the claim itself names which students the practice reached or didn't, rather than adding a separate note.,
   "evidence": 2 to 4 strings taken only from the notes and tally, each starting with its timestamp in brackets, quoting the teacher and students where the notes quote them. Never add evidence that isn't in the notes.,
   "impact": what the evidence shows about the impact on student learning, including which students had access to the thinking and which didn't, and why that matters for this lesson's goal.,
   "levelEvidence": exactly four items, one per level in this order: ${LEVELS.join(", ")}. Each {"level": the level name, "evidence": the evidence from the notes that would point toward that level, or "No evidence in the notes"}. This lays out evidence only. It is not a rating.,
   "notEnough": if the notes don't include enough to write a claim for this indicator, say so and suggest what to look for next time. Otherwise an empty string.}

"flags":
  {"thinEvidence": claims supported by only one note, or by a note that doesn't clearly show it. Each a short sentence. Empty list if none.,
   "highInference": notes that state a conclusion instead of what was seen or heard (like "students were disengaged" or "kids were off task"), each {"note": the note quoted exactly, "question": a question the principal could ask themselves to recall what they actually saw}. Empty list if none.,
   "normsCheck": places where the notes may read quiet, stillness, or compliance as engagement, or read talk, movement, or home language use as off task, plus any note where a behavior label explains what happened instead of describing it, and any redirect with no note on what came just before it. Name each one gently. Empty list if none.,
   "redirectPattern": if the tally shows the same few students redirected again and again, say so without naming them, and say what the notes show about what was happening in the lesson at those moments and whether those students got back into the learning afterward. Empty string if there's no pattern or no tally.}

"participationPattern": two or three sentences summarizing the tally (who was called on, who talked in groups, who was redirected), naming patterns without naming individual students. Empty string if no tally was kept.

"conference":
  {"opening": one open question that invites the teacher's own read of the lesson.,
   "points": two or three conversation points, each tied to a piece of evidence.,
   "nextSteps": one or two possible next steps, connected to what the teacher said they wanted feedback on in the pre-conference, if they said.}

Lens rules: apply the lens guidance above for every lens that's on. Write about conditions around a behavior and the teacher's response, never about a student's character. Describe patterns, not individual students, and never repeat a student identifier from the notes in a way that characterizes that student.

${STYLE_RULES}`;
}

export { lensName };
