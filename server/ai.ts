import { GoogleGenAI } from "@google/genai";
import { mockGenerate } from "./mockAi.js";

/**
 * One place for every AI call, so the provider can change without touching
 * the routes. Order of preference:
 *   1. AI_MOCK=1 (local testing, no AI account used)
 *   2. Replit's managed Gemini integration (AI_INTEGRATIONS_GEMINI_*)
 *   3. A direct Gemini key (GEMINI_API_KEY)
 */
export const MODEL = process.env.GEMINI_MODEL || "gemini-3.1-pro-preview";

let client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (client) return client;
  const baseUrl = process.env.AI_INTEGRATIONS_GEMINI_BASE_URL;
  const integrationKey = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
  if (baseUrl && integrationKey) {
    client = new GoogleGenAI({ apiKey: integrationKey, httpOptions: { apiVersion: "", baseUrl } });
    return client;
  }
  if (process.env.GEMINI_API_KEY) {
    client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    return client;
  }
  throw new Error("AI_NOT_CONFIGURED");
}

export function aiIsConfigured(): boolean {
  return process.env.AI_MOCK === "1"
    || Boolean(process.env.AI_INTEGRATIONS_GEMINI_BASE_URL && process.env.AI_INTEGRATIONS_GEMINI_API_KEY)
    || Boolean(process.env.GEMINI_API_KEY);
}

export type Stage = "pre" | "lensCard" | "post";

export interface AiFile {
  mimeType: string;
  base64: string;
}

/** Ask for JSON back and return the raw text. Callers parse and check it. */
export async function generateJson(
  stage: Stage,
  prompt: string,
  file?: AiFile,
): Promise<string> {
  if (process.env.AI_MOCK === "1") return mockGenerate(stage, prompt);
  const parts: Array<Record<string, unknown>> = [];
  if (file) parts.push({ inlineData: { mimeType: file.mimeType, data: file.base64 } });
  parts.push({ text: prompt });
  const result = await getClient().models.generateContent({
    model: MODEL,
    contents: [{ role: "user", parts }],
    config: {
      responseMimeType: "application/json",
      maxOutputTokens: stage === "lensCard" ? 4096 : 16384,
      temperature: 0.4,
    },
  });
  const usage = result.usageMetadata;
  // Metadata only. Never log lesson text, notes, or answers.
  console.log(JSON.stringify({
    ai: stage,
    finish: result.candidates?.[0]?.finishReason ?? "none",
    promptTokens: usage?.promptTokenCount,
    responseTokens: usage?.candidatesTokenCount,
    thinkingTokens: usage?.thoughtsTokenCount,
  }));
  return result.text ?? "";
}
