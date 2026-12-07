import type { FeedbackRequest, LensId, SetupInfo } from "../shared/types.js";
import { indicatorLabel } from "../shared/frameworks.js";
import { serverFramework } from "./framework.js";

// Lens guidance is shared by the look-for and feedback prompts.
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

function styleRules(): string {
  const fw = serverFramework();
  return `Writing rules:
- Plain language a busy principal can use right away. Warm, direct, and specific to this lesson.
- Use ${fw.rubricShort} ${fw.unit} codes and names exactly as written (for example "${fw.example}").
- Don't name scholars or frameworks. Don't invent details that aren't in the material you were given.
- Never frame students, families, or languages through deficits. Name design features and conditions instead. Don't describe students by a need or ability label ("students who need more support," "struggling learners," "low students"). Say what the notes show, like "the two students with reading IEPs" or "students still on the first paragraph at 9:12."
- Write the way a principal talks to a colleague: contractions ("let's," "I'd," "didn't"), no stiff phrasing like "Let us," and no stock phrases like "diverse voices," "diverse ways," "meaning-making," or "foster a safe environment."
- No markdown, no asterisks, no bold, no em dashes, no emojis.
- Everywhere in your answer, describe what students and the teacher did in the notes' own terms. Don't add or upgrade an action the notes don't record (if a note says a student wrote two lines in one language and one in another, don't say they translated).
- Never guess what a student felt, believed, or intended (not "suggesting she felt only English counted"). Describe what happened and leave the meaning as a question for the principal.${fw.wordingRule ? `\n- ${fw.wordingRule}` : ""}
- Return only valid JSON in exactly the shape described. No text before or after it.`;
}

function cap(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function lensBlock(lenses: LensId[]): string {
  if (lenses.length === 0) return "Lenses on: none.";
  return "Lenses on, with guidance for each:\n" + lenses.map(id => `- ${LENS_GUIDANCE[id]}`).join("\n");
}

function setupBlock(s: SetupInfo): string {
  const fw = serverFramework();
  return [
    `Grade: ${s.grade || "not given"}`,
    `Subject: ${s.content || "not given"}`,
    `Focus ${fw.unitPlural}: ${s.focusIndicators.map(c => indicatorLabel(fw, c)).join("; ")}`,
  ].join("\n");
}

export function buildLookForPrompt(setup: SetupInfo, hasFile: boolean): string {
  const fw = serverFramework();
  const lesson = hasFile
    ? "The lesson is in the attached file."
    : `Lesson:\n"""\n${setup.lessonText}\n"""`;
  return `${cap(fw.principal)} is about to walk into a classroom for a formal observation. The observation uses ${fw.rubric}. Read the lesson and give the principal a few things to look for, so they walk in prepared and curious. You are not evaluating the teacher.

${setupBlock(setup)}

${lensBlock(setup.lenses)}

${lesson}

Return JSON with these keys:

"lookFors": 4 to 6 items, each:
  {"text": one observable thing to watch or listen for, in low-inference language, starting with a verb like "Notice..." or "Listen for...", under 20 words,
   "why": one short sentence naming the moment in the lesson that makes it worth watching, framed as lesson design, never as a student deficit,
   "indicator": the focus ${fw.unit} code it connects to}
  Include at least one strength worth confirming and at least one place where access to the learning could narrow, using the lenses that are on.

"notInPlan": up to 3 short items that matter for the lenses but aren't in the lesson plan (like how partners are formed or what early finishers do). Empty list if nothing is missing.

Use only these indicator codes: ${setup.focusIndicators.join(", ")}.

${styleRules()}`;
}

export function buildFeedbackPrompt(req: FeedbackRequest): string {
  const fw = serverFramework();
  const { setup } = req;
  const lookFors = req.lookFors.length
    ? req.lookFors.map(l => `- ${l.text} (${l.indicator})`).join("\n")
    : "None. The principal observed without a lesson plan.";

  return `You are helping ${fw.principal} turn classroom observation notes into feedback using ${fw.writeUp}, aligned to ${fw.rubric}. This is a draft. The principal will review and edit everything, including the judgment, before it goes anywhere.

${setupBlock(setup)}

${lensBlock(setup.lenses)}

What the principal planned to look for:
${lookFors}

Observation notes (student identifiers are initials or seat numbers only; lines may start with a time in brackets):
"""
${req.notes}
"""

Return JSON with these keys:

"blocks": one item per focus indicator (${setup.focusIndicators.join(", ")}), in that order, each:
  {"indicator": the code,
   "claim": one or two sentences naming a specific, observable pattern in the teacher's practice. Where the lenses apply, the claim itself names which students the practice reached or didn't. Be precise about what kind of access is missing. A student who did the thinking in partner talk (in any language) but wasn't heard in whole group had access to the content and not to the whole-group floor, so say that, and don't group students together under one gap unless the notes show it for each of them.,
   "evidence": 2 to 5 strings taken only from the notes, each starting with its time in brackets if the note has one, quoting the teacher and students where the notes quote them. Never add evidence that isn't in the notes. Don't use a note that states a conclusion or a label (like "being defiant again" or "kids were off task") as evidence; if the same note also records something observable, like what the teacher said, keep only that part. Every pattern the claim or impact names must have at least one evidence line here that shows it (for example, if the impact says share-outs came from a narrow group, include the note that shows who was called on).,
   "impact": what the evidence shows about the impact on student learning, including which students had access to the thinking and which didn't, and why that matters for this lesson's goal. Say only what the evidence lines above show, and describe what students did in the notes' own terms. Never borrow an action that isn't in these notes (if a note says a student looked down, don't say they put their head down). Keep the focus on the teacher's practice and the conditions it set, not on what a student failed to do or missed out on. When a note connects a teacher direction to what a student then did (like a reminder about spelling followed by a student erasing), name that connection, and use the lens it fits.,
   "judgmentLevel": the ${fw.rubricShort} performance level this evidence most supports, exactly one of: ${fw.levels.join(", ")}, or "Not enough evidence" if the notes don't support a judgment for this ${fw.unit}.,
   "judgment": one or two sentences stating that judgment against the rubric and the evidence it rests on. Be honest and specific. If the evidence is mixed, say what would move it up. Most single observations give solid evidence for one or two of the focus areas, not all three. If fewer than three notes directly show the teacher's practice for this one, or you'd list it under thinEvidence, either use "Not enough evidence" or begin this sentence with "Tentative:" and name what the principal would need to see to confirm it.}

"flags":
  {"thinEvidence": claims or judgments supported by only one note, or by a note that doesn't clearly show it. Each a short sentence. Empty list if none.,
   "highInference": go through the notes line by line and include every note that states a conclusion instead of what was seen or heard (like "students were disengaged" or "kids were off task"), each {"note": the note quoted exactly, "question": a question the principal could ask themselves to recall what they actually saw}. Empty list if none.,
   "normsCheck": places where the notes may read quiet, stillness, or compliance as engagement, or read talk, movement, or home language use as off task, plus any note where a behavior label explains what happened instead of describing it, and any redirect with nothing noted about what came just before it. Name each one gently. Empty list if none.}

"participationPattern": two or three sentences on who got called on, who talked, and who was redirected, as far as the notes show, naming patterns without naming individual students. Count carefully: if one student was called on twice, that's two students and three answers, and only say "the same group" when the notes show the same students both times. Describe groups only by what the notes actually record (where they sat, an IEP or ELD status the notes mention), never by a need or ability label like "students needing support" or "struggling students." Don't turn one or two students into a group: if the notes show it for one student, say "one student," and say how many when it's a small number. Empty string if the notes don't show it.

"conference":
  {"opening": one short, open question and nothing else. No praise, no "I noticed," no opinion, and no steering toward a part of the lesson. Good: "How do you think the lesson went?" or "What stood out to you about how students worked today?" Not this: "I noticed great partner talk today. How did you feel it went?" Strengths belong in the points.,
   "points": two or three conversation points. Each one starts with something specific that was seen or heard (with the time if the notes have it) and ends with a question mark, asking the teacher what they noticed or what they make of it. Example shape: "At 10:15 the four answers in the share-out came from the front row. What did you notice about who was sharing?" Describe what happened in the order the notes show it, and don't state causes the notes don't show.,
   "nextSteps": one or two concrete next steps the teacher could try in the next few weeks, built on something already working in the lesson where possible. If a step touches a system bigger than one classroom, like a schoolwide behavior chart, say it's a conversation to have rather than a directive.}

Lens rules: apply the lens guidance above for every lens that's on. Write about conditions around a behavior and the teacher's response, never about a student's character. Describe patterns, not individual students, and never repeat a student identifier from the notes in a way that characterizes that student. A judgment is about the teacher's practice, never about students.

${styleRules()}`;
}
