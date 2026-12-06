import type { Stage } from "./ai.js";

/**
 * Canned answers for local testing (AI_MOCK=1). They follow the same JSON
 * shapes the real prompts ask for, so every screen can be checked without
 * spending AI calls. Never used when a real AI provider is configured.
 */
export async function mockGenerate(stage: Stage, prompt: string): Promise<string> {
  await new Promise(r => setTimeout(r, Number(process.env.AI_MOCK_DELAY_MS ?? 400)));
  const codes = (prompt.match(/Use only these indicator codes: ([^\n.]+)/)?.[1]
    ?? prompt.match(/one item per focus indicator \(([^)]+)\)/)?.[1]
    ?? "II-A, II-B").split(",").map(s => s.trim());
  const a = codes[0] ?? "II-A";
  const b = codes[1] ?? a;

  if (stage === "pre") {
    return JSON.stringify({
      strengths: [
        { text: "Students turn and talk with a partner before anyone shares with the whole class, so more students rehearse an idea before they're asked to say it out loud.", indicator: a },
        { text: "The exit ticket asks students to explain their reasoning, not just give an answer, so the teacher can see thinking and adjust tomorrow.", indicator: b },
        { text: "The opening question connects the content to students' own neighborhoods.", indicator: a },
      ],
      gaps: [
        { moment: "Independent reading of the two-page article", who: "Students with language-based learning disabilities and multilingual learners", why: "The plan has no audio or partner reading option, so getting to the ideas depends on decoding a dense text alone.", indicator: a },
        { moment: "Whole-class share", who: "Students who are quieter or newer to English", why: "Cold calling is the only share structure, so the same confident voices may carry the discussion.", indicator: b },
        { moment: "Early finishers", who: "Students who finish the exit ticket first", why: "The plan says early finishers start tomorrow's worksheet, which is more of the same work.", indicator: a },
      ],
      lookFors: [
        { text: "Listen for whether both partners speak before the whole-class share.", indicator: a, source: "strength" },
        { text: "Notice what the exit ticket asks students to explain.", indicator: b, source: "strength" },
        { text: "Notice who uses their neighborhood in their answer to the opening question.", indicator: a, source: "strength" },
        { text: "Notice how students get into the article if they don't read it on their own.", indicator: a, source: "gap" },
        { text: "Notice who is called on during the share, and who isn't.", indicator: b, source: "gap" },
        { text: "Notice what early finishers do and who finishes first.", indicator: a, source: "gap" },
      ],
      conferenceQuestions: [
        "When students get to the partner talk, how are you thinking about who talks first?",
        "What are you hoping to learn from the exit ticket?",
        "How are you planning for students who find the article hard to get into?",
        "Which part of this lesson are you most curious about?",
      ],
      reflectionPrompts: [
        "Which students are you most curious about during this lesson, and why?",
        "Where in the lesson do you expect students to do the most thinking?",
        "What would you like feedback on?",
      ],
      notInPlan: ["How partners are formed", "What students do if they finish early, beyond the worksheet"],
    });
  }

  if (stage === "lensCard") {
    const items = [...prompt.matchAll(/^- \[([^\]]+)\] (.+?) \(([^)]+)\)$/gm)];
    return JSON.stringify({
      feedbackFocus: prompt.includes("Pre-conference notes (may be blank):\n\"\"\"\nnone") ? "" : "The teacher wants feedback on partner talk.",
      lookFors: items.map(m => ({ id: m[1], text: m[2], indicator: m[3] })),
      reminder: "Write what you see and hear, not what it means yet.",
    });
  }

  return JSON.stringify({
    blocks: codes.map(code => ({
      indicator: code,
      claim: "Partner talk before the whole-class share opened the discussion to more students, but the share itself stayed with a few voices.",
      evidence: [
        "[9:05 AM] Teacher: \"Turn to your partner and tell them one place in your neighborhood that has changed.\"",
        "[9:12 AM] Four students shared, all from the front two tables.",
      ],
      impact: "More students rehearsed an idea, but fewer than half got to put their thinking in front of the class, so the teacher heard from a narrow slice of the room.",
      levelEvidence: [
        { level: "Unsatisfactory", evidence: "No evidence in the notes" },
        { level: "Needs Improvement", evidence: "[9:12 AM] Share stayed with the front two tables." },
        { level: "Proficient", evidence: "[9:05 AM] Every student had a partner talk turn before sharing." },
        { level: "Exemplary", evidence: "No evidence in the notes" },
      ],
      notEnough: "",
    })),
    flags: {
      thinEvidence: ["The claim about the exit ticket rests on one note."],
      highInference: [{ note: "kids at table 4 were off task", question: "What were the students at table 4 saying and doing at that moment?" }],
      normsCheck: ["The note at 9:20 reads a quiet room as engaged. What did you see students doing?"],
      redirectPattern: "Two students were redirected three or more times, each time during independent reading, and the notes don't show them getting back into the article afterward.",
    },
    participationPattern: "Most calls went to students at the front tables. Partner talk spread voice more evenly. Redirects clustered during independent reading.",
    conference: {
      opening: "How do you think the partner talk went?",
      points: [
        "Partner talk got every student talking at 9:05.",
        "The whole-class share at 9:12 came from the front two tables.",
      ],
      nextSteps: ["Try a structured share, like partners reporting out for each other, so more voices reach the whole class."],
    },
  });
}
