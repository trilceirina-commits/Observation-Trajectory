---
name: AI provider choice
description: The app runs on Replit AI Integrations; provider is picked automatically in server/ai.ts
---

The app uses Replit AI Integrations, billed through Replit. server/ai.ts picks the first connected provider: Gemini (gemini-3.1-pro-preview), then Anthropic (claude-sonnet-5), then OpenAI (gpt-5.5).

**Why:** A free-tier AI Studio key had zero Pro quota, and Flash Lite was too light for the nuanced parts of the write-up. Gemini wasn't offered as a connectable integration in this workspace, so the code supports Claude and OpenAI too.

**How to apply:** Don't set AI_MODEL or GEMINI_MODEL, or switch to a lighter model, without asking the owner. Don't edit app code through the agent; the owner makes code changes outside Replit and pulls them.
