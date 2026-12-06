# Observation Trajectory

A formal observation cycle for a Massachusetts principal, aligned to the DESE Model Classroom Teacher Rubric (June 2024) and the Skillful Leader claim, evidence, impact, judgment write-up.

Six steps for each observation:

1. Setup: teacher label, grade, content, focus indicators (II-A and II-B by default, up to 3), lenses, and the lesson (PDF, Word, or pasted).
2. Pre-observation plan (AI): strengths, possible access gaps, look-fors, pre-conference questions, and teacher reflection prompts.
3. Pre-conference: notes on what the teacher shared, then the AI makes the lens card.
4. Observation notes: timestamped lines, tags tied to the lens card, a participation tally (initials or seat numbers only) with redirect notes, and "what surprised me". No AI runs here.
5. Write-up draft (AI): claim, evidence, impact for each indicator, with the judgment left for the principal, plus evidence flags and a participation pattern.
6. Post-conference: an editable conference plan and the next steps agreed on.

Lenses: Voice and Thinking, Seen Through a Behavior Label (both on by default), Multilingual Learners, Students with Disabilities (IEP and 504), Language-Based Learning Disabilities, and Beyond Done.

## Privacy

- Observations are saved only in the principal's browser (localStorage). Nothing is stored on the server.
- Uploaded lesson files are sent for the planning step and not kept.
- Server logs record only AI stage, finish reason, and token counts, never lesson text, notes, or answers.
- Student names are kept out by design: the app asks for initials or seat numbers and flags labels that look like names.

## Secrets (Replit Secrets)

| Secret | What it's for |
| --- | --- |
| `APP_ACCESS_CODES` | One or more access codes, comma separated, for example `ma-pilot-2026` |
| `SESSION_SECRET` | Any long random string (16+ characters), used to sign the access cookie |
| Gemini integration | Add Replit's managed Gemini integration, which sets `AI_INTEGRATIONS_GEMINI_BASE_URL` and `AI_INTEGRATIONS_GEMINI_API_KEY`. Or set `GEMINI_API_KEY` directly |
| `GEMINI_MODEL` (optional) | Defaults to `gemini-3.1-pro-preview`, the same model as the Curriculum Analyzer |
| `AI_MOCK` (testing only) | Set to `1` to use canned answers without spending AI calls |

## Commands

- `npm install`
- `npm run dev` (runs on port 5000 with live reload)
- `npm test`
- `npm run typecheck`
- `npm run build` then `npm start` (what publishing runs)

## Running on Replit

- Runtime: Node.js 22. The test runner requires Node.js 22.12 or newer.
- Use the **Run** button to start the `Start application` workflow (`npm run dev`).
- Express serves the app and API together on `0.0.0.0:5000`; Vite provides live reload in development.
- Set `APP_ACCESS_CODES` and `SESSION_SECRET` in Secrets before signing in.
- AI planning and write-ups also require either the managed Gemini variables listed above or a direct `GEMINI_API_KEY`. Do not enable `AI_MOCK` for real observations.
- AI runs through Replit's managed Gemini integration on the Pro model (`gemini-3.1-pro-preview`, the same model as the Curriculum Analyzer). No `GEMINI_MODEL` override is set. A direct AI Studio key on the free tier has no Pro quota, so don't fall back to one without billing.
- To verify an installation, run `npm run typecheck`, `npm test`, and `npm run build`.
