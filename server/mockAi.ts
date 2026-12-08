import type { Stage } from "./ai.js";

/**
 * Canned answers for local testing (AI_MOCK=1). They follow the same JSON
 * shapes the real prompts ask for, so every screen can be checked without
 * spending AI calls. Never used when a real AI provider is configured.
 */
export async function mockGenerate(stage: Stage, prompt: string): Promise<string> {
  await new Promise(r => setTimeout(r, Number(process.env.AI_MOCK_DELAY_MS ?? 400)));
  // Tests only: pretend the AI service failed.
  if (process.env.AI_MOCK_FAIL === "1") throw new Error("mock failure");
  const codes = (prompt.match(/Use only these indicator codes: ([^\n.]+)/)?.[1]
    ?? prompt.match(/one item per focus indicator \(([^)]+)\)/)?.[1]
    ?? "II-A, II-B").split(",").map(s => s.trim());
  const a = codes[0] ?? "II-A";
  const b = codes[1] ?? a;

  if (stage === "lookFors") {
    return JSON.stringify({
      lookFors: [
        { text: "Listen for whether both partners speak before the whole-class share.", why: "The opening turn and talk is the lesson's main way into the thinking.", indicator: a },
        { text: "Notice how students get into the article if they don't read it on their own.", why: "The plan has silent solo reading of a two-page text with no audio or partner option.", indicator: a },
        { text: "Notice who gets called on during the cold call, and from which tables.", why: "Popsicle sticks are the only whole-class share structure.", indicator: b },
        { text: "Notice what happens right before a student clips down, and what happens after.", why: "Clip downs are planned for the silent reading block.", indicator: b },
        { text: "Notice what early finishers do and who finishes first.", why: "Early finishers get Dojo points and a word search.", indicator: a },
      ],
      notInPlan: ["How partners are formed", "What a student does when stuck on the article"],
    });
  }

  return JSON.stringify({
    blocks: codes.map(code => ({
      indicator: code,
      claim: "Partner talk opened the thinking to every student, including multilingual learners using their home languages, but the whole-class share stayed with a few students from one table.",
      evidence: [
        "[9:05] Turn and talk. Both partners talking at the tables near me. S4 and S5 talking in Spanish, then S5: \"the laundromat is a phone store now.\"",
        "[9:12] Popsicle sticks: S2, S9, S11 share. All three from the same table.",
      ],
      impact: "Most students rehearsed an idea, but the teacher only heard thinking from one table in whole group, so they have a narrow read of where the class is.",
      judgmentLevel: "Proficient",
      judgment: "Proficient. Partner talk is strong and consistent, and the next step is getting that thinking into the whole-class discussion.",
    })),
    flags: {
      thinEvidence: ["The claim about assessment rests on one note about the exit ticket."],
      highInference: [{ note: "Kids at the Sparrow table were off task.", question: "What were students at that table saying and doing at that moment?" }],
      normsCheck: ["\"Room was silent and everyone was engaged\" reads quiet as engagement. What did you see students doing with the article?"],
    },
    participationPattern: "Whole-class calls went to one table. Partner talk spread voice across the room. Redirects clustered during silent reading.",
    conference: {
      opening: "How do you think the partner talk went today?",
      points: ["Partner talk got every student talking at 9:05.", "The whole-class share at 9:12 came from one table."],
      nextSteps: ["Try partners reporting out for each other so more voices reach the whole class."],
    },
  });
}
