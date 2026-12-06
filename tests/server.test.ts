import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";
import { clean, parsePost, parsePre } from "../server/parse";
import { buildPostPrompt, buildPrePrompt } from "../server/prompts";
import type { PostRequest, SetupInfo } from "../shared/types";

beforeAll(() => {
  process.env.AI_MOCK = "1";
  process.env.AI_MOCK_DELAY_MS = "0";
  process.env.SESSION_SECRET = "test-secret-at-least-16";
  process.env.APP_ACCESS_CODES = "Pilot-Code-1, second";
});

const setup: SetupInfo = {
  teacherLabel: "T1", grade: "4", content: "ELA", date: "2026-12-10",
  focusIndicators: ["II-A", "II-B"], practiceGoal: "", lenses: ["voice", "behavior"],
  classContext: "", lessonText: "Students read an article about their neighborhood and turn and talk.",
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
    expect((await request(app).post("/api/pre").send({ setup })).status).toBe(401);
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
  it("builds a pre-observation plan from pasted text", async () => {
    const { app, cookie } = await signedIn();
    const res = await request(app).post("/api/pre").set("Cookie", cookie).send({ setup });
    expect(res.status).toBe(200);
    expect(res.body.data.lookFors.length).toBeGreaterThan(0);
    expect(res.body.data.lookFors[0].id).toBeTruthy();
  });

  it("keeps the heartbeat stream to one final result event", async () => {
    const { app, cookie } = await signedIn();
    const res = await request(app).post("/api/pre").set("Cookie", cookie).set("Accept", "text/event-stream").send({ setup });
    expect(res.text).toContain("event: result");
    expect(res.text.match(/event: /g)?.length).toBe(1);
  });

  it("refuses bad setup", async () => {
    const { app, cookie } = await signedIn();
    const none = await request(app).post("/api/pre").set("Cookie", cookie).send({ setup: { ...setup, focusIndicators: [] } });
    expect(none.status).toBe(400);
    const four = await request(app).post("/api/pre").set("Cookie", cookie).send({ setup: { ...setup, focusIndicators: ["I-A", "I-B", "II-A", "II-B"] } });
    expect(four.status).toBe(400);
    const noLesson = await request(app).post("/api/pre").set("Cookie", cookie).send({ setup: { ...setup, lessonText: "" } });
    expect(noLesson.status).toBe(400);
  });

  it("refuses a file that isn't a real PDF", async () => {
    const { app, cookie } = await signedIn();
    const res = await request(app).post("/api/pre").set("Cookie", cookie).send({
      setup: { ...setup, lessonText: "" },
      file: { name: "lesson.pdf", mimeType: "application/pdf", base64: Buffer.from("hello").toString("base64") },
    });
    expect(res.status).toBe(400);
  });

  it("makes a lens card that keeps the look-for ids", async () => {
    const { app, cookie } = await signedIn();
    const selected = [{ id: "abc12345", text: "Notice who talks first.", indicator: "II-A", source: "gap" }];
    const res = await request(app).post("/api/lens-card").set("Cookie", cookie).send({ setup, selected, preconferenceNotes: "" });
    expect(res.status).toBe(200);
    expect(res.body.data.lookFors[0].id).toBe("abc12345");
  });

  it("needs notes before drafting, then returns one block per indicator", async () => {
    const { app, cookie } = await signedIn();
    const empty = await request(app).post("/api/post").set("Cookie", cookie).send({ setup, notes: [] });
    expect(empty.status).toBe(400);
    const res = await request(app).post("/api/post").set("Cookie", cookie).send({
      setup, pre: null, lensCard: null, preconferenceNotes: "", surprises: "",
      notes: [{ id: "1", time: new Date().toISOString(), text: "T: turn and talk", tags: [] }],
      tally: [{ id: "r", label: "S4", calledOn: 2, talk: 1, redirected: 3, redirectNotes: ["long wait"] }],
    });
    expect(res.status).toBe(200);
    expect(res.body.data.blocks.map((b: { indicator: string }) => b.indicator)).toEqual(["II-A", "II-B"]);
    expect(res.body.data.blocks[0].levelEvidence).toHaveLength(4);
  });
});

describe("cleanup and parsing", () => {
  it("removes markdown and em dashes", () => {
    expect(clean("**Bold** idea — with a dash")).toBe("Bold idea, with a dash");
    expect(clean("## Heading")).toBe("Heading");
  });

  it("keeps indicator codes inside the chosen set and fills missing blocks", () => {
    const pre = parsePre(JSON.stringify({ strengths: [{ text: "x", indicator: "IV-C" }], gaps: [], lookFors: [] }), ["II-A"]);
    expect(pre.strengths[0].indicator).toBe("II-A");
    const post = parsePost(JSON.stringify({ blocks: [{ indicator: "II-B", claim: "c", evidence: [], impact: "i", levelEvidence: [] }] }), ["II-A", "II-B"]);
    expect(post.blocks.map(b => b.indicator)).toEqual(["II-A", "II-B"]);
    expect(post.blocks[0].notEnough).toBeTruthy();
    expect(post.blocks[1].levelEvidence.map(l => l.evidence)).toEqual(Array(4).fill("No evidence in the notes"));
  });

  it("reads JSON wrapped in a code fence", () => {
    const pre = parsePre("```json\n{\"strengths\":[{\"text\":\"a\",\"indicator\":\"II-A\"}]}\n```", ["II-A"]);
    expect(pre.strengths).toHaveLength(1);
  });
});

describe("prompts", () => {
  it("only includes guidance for lenses that are on", () => {
    const p = buildPrePrompt(setup, false);
    expect(p).toContain("Seen Through a Behavior Label");
    expect(p).not.toContain("Beyond Done:");
    expect(p).toContain("II-A Instruction");
  });

  it("uses impact, never interpretation, and never asks for a rating", () => {
    const req: PostRequest = {
      setup, pre: null, lensCard: null, preconferenceNotes: "", surprises: "",
      notes: [{ id: "1", time: new Date().toISOString(), text: "note", tags: [] }], tally: [],
    };
    const p = buildPostPrompt(req);
    expect(p).toContain("claim, evidence, impact, judgment");
    expect(p.toLowerCase()).not.toContain("interpretation");
    expect(p).toContain("never assign or suggest a rubric level");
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
