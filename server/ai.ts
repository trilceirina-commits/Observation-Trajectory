import { GoogleGenAI } from "@google/genai";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { mockGenerate } from "./mockAi.js";

/**
 * One place for every AI call, so the provider can change without touching
 * the routes. The first provider that has credentials wins:
 *   1. AI_MOCK=1 (local testing, no AI account used)
 *   2. Replit AI Integrations: Gemini, then Anthropic (Claude), then OpenAI
 *   3. Direct keys: GEMINI_API_KEY, ANTHROPIC_API_KEY, OPENAI_API_KEY
 * AI_MODEL overrides the default model for whichever provider is used.
 */
export type Provider = "mock" | "gemini" | "anthropic" | "openai";

const DEFAULT_MODELS: Record<Exclude<Provider, "mock">, string> = {
  gemini: "gemini-3.1-pro-preview",
  anthropic: "claude-sonnet-5",
  openai: "gpt-5.5",
};

interface ProviderConfig {
  provider: Provider;
  apiKey?: string;
  baseUrl?: string;
}

export function resolveProvider(env: NodeJS.ProcessEnv = process.env): ProviderConfig | null {
  if (env.AI_MOCK === "1") return { provider: "mock" };
  const pairs: Array<[Exclude<Provider, "mock">, string | undefined, string | undefined]> = [
    ["gemini", env.AI_INTEGRATIONS_GEMINI_API_KEY, env.AI_INTEGRATIONS_GEMINI_BASE_URL],
    ["anthropic", env.AI_INTEGRATIONS_ANTHROPIC_API_KEY, env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL],
    ["openai", env.AI_INTEGRATIONS_OPENAI_API_KEY, env.AI_INTEGRATIONS_OPENAI_BASE_URL],
  ];
  for (const [provider, apiKey, baseUrl] of pairs) {
    if (apiKey && baseUrl) return { provider, apiKey, baseUrl };
  }
  if (env.GEMINI_API_KEY) return { provider: "gemini", apiKey: env.GEMINI_API_KEY };
  if (env.ANTHROPIC_API_KEY) return { provider: "anthropic", apiKey: env.ANTHROPIC_API_KEY };
  if (env.OPENAI_API_KEY) return { provider: "openai", apiKey: env.OPENAI_API_KEY };
  return null;
}

export function modelFor(provider: Provider, env: NodeJS.ProcessEnv = process.env): string {
  if (provider === "mock") return "mock";
  if (env.AI_MODEL) return env.AI_MODEL;
  if (provider === "gemini" && env.GEMINI_MODEL) return env.GEMINI_MODEL;
  return DEFAULT_MODELS[provider];
}

export function aiIsConfigured(): boolean {
  return resolveProvider() !== null;
}

export type Stage = "pre" | "lensCard" | "post";

export interface AiFile {
  mimeType: string;
  base64: string;
}

let cached: { key: string; client: unknown } | null = null;
function client<T>(config: ProviderConfig, make: () => T): T {
  const key = `${config.provider}|${config.baseUrl ?? ""}|${config.apiKey ?? ""}`;
  if (!cached || cached.key !== key) cached = { key, client: make() };
  return cached.client as T;
}

function logUsage(stage: Stage, provider: Provider, finish: string | null | undefined, input?: number, output?: number) {
  // Metadata only. Never log lesson text, notes, or answers.
  console.log(JSON.stringify({ ai: stage, provider, finish: finish ?? "none", inputTokens: input, outputTokens: output }));
}

const SYSTEM = "You return only valid JSON that matches the shape the user describes. No text before or after the JSON.";

/** Ask for JSON back and return the raw text. Callers parse and check it. */
export async function generateJson(stage: Stage, prompt: string, file?: AiFile): Promise<string> {
  const config = resolveProvider();
  if (!config) throw new Error("AI_NOT_CONFIGURED");
  if (config.provider === "mock") return mockGenerate(stage, prompt);
  const model = modelFor(config.provider);
  const maxTokens = stage === "lensCard" ? 4096 : 16384;

  if (config.provider === "gemini") {
    const ai = client(config, () => new GoogleGenAI(config.baseUrl
      ? { apiKey: config.apiKey!, httpOptions: { apiVersion: "", baseUrl: config.baseUrl } }
      : { apiKey: config.apiKey! }));
    const parts: Array<Record<string, unknown>> = [];
    if (file) parts.push({ inlineData: { mimeType: file.mimeType, data: file.base64 } });
    parts.push({ text: prompt });
    const result = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config: { responseMimeType: "application/json", maxOutputTokens: maxTokens, temperature: 0.4 },
    });
    logUsage(stage, "gemini", result.candidates?.[0]?.finishReason, result.usageMetadata?.promptTokenCount, result.usageMetadata?.candidatesTokenCount);
    return result.text ?? "";
  }

  if (config.provider === "anthropic") {
    const anthropic = client(config, () => new Anthropic({ apiKey: config.apiKey, ...(config.baseUrl ? { baseURL: config.baseUrl } : {}) }));
    const content: Anthropic.ContentBlockParam[] = [];
    if (file) {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: file.base64 } });
    }
    content.push({ type: "text", text: prompt });
    const result = await anthropic.messages.create({
      model,
      max_tokens: maxTokens,
      system: SYSTEM,
      messages: [{ role: "user", content }],
    });
    logUsage(stage, "anthropic", result.stop_reason, result.usage?.input_tokens, result.usage?.output_tokens);
    return result.content.map(block => (block.type === "text" ? block.text : "")).join("");
  }

  const openai = client(config, () => new OpenAI({ apiKey: config.apiKey, ...(config.baseUrl ? { baseURL: config.baseUrl } : {}) }));
  const userContent: OpenAI.Chat.ChatCompletionContentPart[] = [];
  if (file) {
    userContent.push({ type: "file", file: { filename: "lesson.pdf", file_data: `data:application/pdf;base64,${file.base64}` } });
  }
  userContent.push({ type: "text", text: prompt });
  const result = await openai.chat.completions.create({
    model,
    max_completion_tokens: maxTokens,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: userContent },
    ],
  });
  logUsage(stage, "openai", result.choices[0]?.finish_reason, result.usage?.prompt_tokens, result.usage?.completion_tokens);
  return result.choices[0]?.message?.content ?? "";
}
