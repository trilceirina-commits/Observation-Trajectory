import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";
import { clean, parseFeedback, parseLookFors } from "../server/parse";
import { buildFeedbackPrompt, buildLookForPrompt } from "../server/prompts";
import type { SetupInfo } from "../shared/types";

// Tests start on the default (MA) version, whatever FRAMEWORK the project has set.
const projectFramework = process.env.FRAMEWORK;
afterAll(() => {
  if (projectFramework === undefined) delete process.env.FRAMEWORK;
  else process.env.FRAMEWORK = projectFramework;
});

beforeAll(() => {
  delete process.env.FRAMEWORK;
  process.env.AI_MOCK = "1";
  process.env.AI_MOCK_DELAY_MS = "0";
  process.env.SESSION_SECRET = "test-secret-at-least-16";
  process.env.APP_ACCESS_CODES = "Pilot-Code-1, second";
});

const setup: SetupInfo = {
  teacherLabel: "T1", grade: "4", content: "ELA",
  focusIndicators: ["II-A", "II-B"], lenses: ["voice", "behavior"],
  lessonText: "Students read an article about their neighborhood and turn and talk.",
};

async function signedIn() {
  const app = createApp();
  const res = await request(app).post("/api/access").send({ code: "pilot-code-1" });
  expect(res.status).toBe(200);
  const cookie = res.headers["set-cookie"] as unknown as string[];
  return { app, cookie };
}

describe("access", () => {
  it("rejects a wrong code and blocks AI routes without access", async () => {
    const app = createApp();
    expect((await request(app).post("/api/access").send({ code: "nope" })).status).toBe(401);
    expect((await request(app).post("/api/look-fors").send({ setup })).status).toBe(401);
    const status = await request(app).get("/api/access");
    expect(status.body.access).toBe(false);
  });

  it("accepts any configured code, ignoring case and spaces", async () => {
    const { app, cookie } = await signedIn();
    const status = await request(app).get("/api/access").set("Cookie", cookie);
    expect(status.body.access).toBe(true);
    expect((await request(app).post("/api/access").send({ code: " SECOND " })).status).toBe(200);
  });

  it("rejects a tampered cookie", async () => {
    const app = createApp();
    const status = await request(app).get("/api/access").set("Cookie", `ot_access=${Date.now() + 99999}.forged`);
    expect(status.body.access).toBe(false);
  });
});

describe("AI routes (mock)", () => {
  it("gives look-fors from pasted text", async () => {
    const { app, cookie } = await signedIn();
    const res = await request(app).post("/api/look-fors").set("Cookie", cookie).send({ setup });
    expect(res.status).toBe(200);
    expect(res.body.data.lookFors.length).toBeGreaterThan(2);
    expect(res.body.data.lookFors[0].why).toBeTruthy();
  });

  it("keeps the heartbeat stream to one final result event", async () => {
    const { app, cookie } = await signedIn();
    const res = await request(app).post("/api/look-fors").set("Cookie", cookie).set("Accept", "text/event-stream").send({ setup });
    expect(res.text).toContain("event: result");
    expect(res.text.match(/event: /g)?.length).toBe(1);
  });

  it("refuses bad setup", async () => {
    const { app, cookie } = await signedIn();
    expect((await request(app).post("/api/look-fors").set("Cookie", cookie).send({ setup: { ...setup, focusIndicators: [] } })).status).toBe(400);
    expect((await request(app).post("/api/look-fors").set("Cookie", cookie).send({ setup: { ...setup, focusIndicators: ["I-A", "I-B", "II-A", "II-B"] } })).status).toBe(400);
    expect((await request(app).post("/api/look-fors").set("Cookie", cookie).send({ setup: { ...setup, lessonText: "" } })).status).toBe(400);
  });

  it("refuses a file that isn't a real PDF", async () => {
    const { app, cookie } = await signedIn();
    const res = await request(app).post("/api/look-fors").set("Cookie", cookie).send({
      setup: { ...setup, lessonText: "" },
      file: { name: "lesson.pdf", mimeType: "application/pdf", base64: Buffer.from("hello").toString("base64") },
    });
    expect(res.status).toBe(400);
  });

  it("needs notes, then returns one block per indicator with a judgment", async () => {
    const { app, cookie } = await signedIn();
    const empty = await request(app).post("/api/feedback").set("Cookie", cookie).send({ setup, notes: "[9:01] " });
    expect(empty.status).toBe(400);
    const res = await request(app).post("/api/feedback").set("Cookie", cookie).send({
      setup, lookFors: [], notes: "[9:01] T: turn and talk with your partner about one change in your neighborhood.",
    });
    expect(res.status).toBe(200);
    expect(res.body.data.blocks.map((b: { indicator: string }) => b.indicator)).toEqual(["II-A", "II-B"]);
    expect(res.body.data.blocks[0].judgmentLevel).toBe("Proficient");
    expect(res.body.data.blocks[0].judgment).toBeTruthy();
  });
});

describe("cleanup and parsing", () => {
  it("removes markdown and em dashes", () => {
    expect(clean("**Bold** idea \u2014 with a dash")).toBe("Bold idea, with a dash");
    expect(clean("## Heading")).toBe("Heading");
  });

  it("keeps indicator codes inside the chosen set and fills missing blocks", () => {
    const lf = parseLookFors(JSON.stringify({ lookFors: [{ text: "x", why: "y", indicator: "IV-C" }] }), ["II-A"]);
    expect(lf.lookFors[0].indicator).toBe("II-A");
    const fb = parseFeedback(JSON.stringify({ blocks: [{ indicator: "II-B", claim: "c", evidence: [], impact: "i", judgmentLevel: "proficient", judgment: "j" }] }), ["II-A", "II-B"]);
    expect(fb.blocks.map(b => b.indicator)).toEqual(["II-A", "II-B"]);
    expect(fb.blocks[0].judgmentLevel).toBe("Not enough evidence");
    expect(fb.blocks[1].judgmentLevel).toBe("Proficient");
  });

  it("treats an unknown level as not enough evidence", () => {
    const fb = parseFeedback(JSON.stringify({ blocks: [{ indicator: "II-A", judgmentLevel: "Great", judgment: "j" }] }), ["II-A"]);
    expect(fb.blocks[0].judgmentLevel).toBe("Not enough evidence");
  });

  it("reads JSON wrapped in a code fence", () => {
    const lf = parseLookFors("```json\n{\"lookFors\":[{\"text\":\"a\",\"indicator\":\"II-A\"}]}\n```", ["II-A"]);
    expect(lf.lookFors).toHaveLength(1);
  });
});

describe("prompts", () => {
  it("only includes guidance for lenses that are on", () => {
    const p = buildLookForPrompt(setup, false);
    expect(p).toContain("Seen Through a Behavior Label");
    expect(p).not.toContain("Beyond Done:");
    expect(p).toContain("II-A Instruction");
  });

  it("uses impact, never interpretation, and asks for a judgment level", () => {
    const p = buildFeedbackPrompt({ setup, lookFors: [], notes: "note" });
    expect(p).toContain("claim, evidence, impact, judgment");
    expect(p.toLowerCase()).not.toContain("interpretation");
    expect(p).toContain("judgmentLevel");
    expect(p).toContain("Not enough evidence");
  });
});

describe("versions (FRAMEWORK secret)", () => {
  const ncSetup: SetupInfo = { ...setup, focusIndicators: ["IIa", "IVc"] };
  const natSetup: SetupInfo = { ...setup, focusIndicators: ["S3", "S8"] };

  it("defaults to MA and reports the version to the browser", async () => {
    delete process.env.FRAMEWORK;
    const res = await request(createApp()).get("/api/access");
    expect(res.body.framework).toBe("MA");
    expect(buildFeedbackPrompt({ setup, lookFors: [], notes: "note" })).toContain("Massachusetts");
  });

  it("NC uses NCEES elements and NC levels, with no Massachusetts text", async () => {
    process.env.FRAMEWORK = "nc";
    try {
      const p = buildFeedbackPrompt({ setup: ncSetup, lookFors: [], notes: "note" });
      expect(p).toContain("North Carolina");
      expect(p).toContain("IIa Provide a nurturing environment for each child");
      expect(p).toContain("Accomplished");
      expect(p).not.toMatch(/Massachusetts|DESE|Skillful Leader/);
      expect(p).toContain("Don't use the words \"equity,\"");
      const { app, cookie } = await signedIn();
      expect((await request(app).get("/api/access")).body.framework).toBe("NC");
      expect((await request(app).post("/api/look-fors").set("Cookie", cookie).send({ setup })).status).toBe(400);
      const res = await request(app).post("/api/feedback").set("Cookie", cookie)
        .send({ setup: ncSetup, lookFors: [], notes: "[9:00] Students talked in pairs about the article and pointed at the text." });
      expect(res.status).toBe(200);
      expect(res.body.data.blocks.map((b: { indicator: string }) => b.indicator)).toEqual(["IIa", "IVc"]);
      expect(parseFeedback(JSON.stringify({ blocks: [{ indicator: "iva.", judgmentLevel: "accomplished" }] }), ["IVa"]).blocks[0])
        .toMatchObject({ indicator: "IVa", judgmentLevel: "Accomplished" });
    } finally {
      delete process.env.FRAMEWORK;
    }
  });

  it("National uses InTASC standards and general levels", () => {
    process.env.FRAMEWORK = "NATIONAL";
    try {
      const p = buildLookForPrompt(natSetup, false);
      expect(p).toContain("InTASC");
      expect(p).toContain("S3 Learning Environments");
      expect(p).not.toMatch(/Massachusetts|DESE|North Carolina/);
      expect(p).toContain("Don't use the words \"equity,\"");
      expect(buildFeedbackPrompt({ setup: natSetup, lookFors: [], notes: "n" })).toContain("Beginning, Developing, Proficient, Distinguished");
    } finally {
      delete process.env.FRAMEWORK;
    }
  });
});

describe("provider choice", async () => {
  const { resolveProvider, modelFor } = await import("../server/ai");
  it("prefers Replit integrations in order: Gemini, Anthropic, OpenAI", () => {
    expect(resolveProvider({ AI_INTEGRATIONS_ANTHROPIC_API_KEY: "a", AI_INTEGRATIONS_ANTHROPIC_BASE_URL: "u", AI_INTEGRATIONS_OPENAI_API_KEY: "o", AI_INTEGRATIONS_OPENAI_BASE_URL: "u" })?.provider).toBe("anthropic");
    expect(resolveProvider({ AI_INTEGRATIONS_OPENAI_API_KEY: "o", AI_INTEGRATIONS_OPENAI_BASE_URL: "u", GEMINI_API_KEY: "g" })?.provider).toBe("openai");
    expect(resolveProvider({ GEMINI_API_KEY: "g" })?.provider).toBe("gemini");
    expect(resolveProvider({})).toBeNull();
  });
  it("uses sensible default models and honors AI_MODEL", () => {
    expect(modelFor("anthropic", {})).toBe("claude-sonnet-5");
    expect(modelFor("gemini", {})).toBe("gemini-3.1-pro-preview");
    expect(modelFor("openai", { AI_MODEL: "gpt-4.1" })).toBe("gpt-4.1");
  });
});
