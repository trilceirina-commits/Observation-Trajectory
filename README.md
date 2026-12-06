# Observation Trajectory

A formal observation cycle for a Massachusetts principal, aligned to the DESE Model Classroom Teacher Rubric (June 2024) and the Skillful Leader claim, evidence, impact, judgment write-up.

One screen, laid out like the Curriculum Analyzer:

- Sidebar: quick clicks for teacher (recent teachers are remembered), grade, subject, focus indicators (II-A and II-B by default, up to 3), and lenses, plus an optional lesson upload or paste.
- Uploading the lesson gives 4 to 6 look-fors at the top of the main page.
- Main page: one large notes box. Each new line gets a time stamp (can be turned off).
- Draft feedback: claim, evidence, impact, and a drafted judgment (DESE level plus a sentence) for each focus indicator, with evidence checks, a participation pattern, and a post-conference plan. Everything is labeled as a draft for the principal to review.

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
| AI connection | Any one of Replit's AI Integrations: Gemini (`gemini-3.1-pro-preview`), Anthropic Claude (`claude-sonnet-5`), or OpenAI (`gpt-5.5`). The app uses the first one it finds, in that order. Direct keys also work: `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` |
| `AI_MODEL` (optional) | Overrides the default model for whichever provider is connected |
| `AI_MOCK` (testing only) | Set to `1` to use canned answers without spending AI calls |

## Commands

- `npm install`
- `npm run dev` (runs on port 5000 with live reload)
- `npm test`
- `npm run typecheck`
- `npm run build` then `npm start` (what publishing runs)
