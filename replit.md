# Full Circle Observation (MA, NC, and National)

A formal observation cycle for a principal: look-fors from the lesson, time-stamped notes, and a drafted claim, evidence, impact, and judgment write-up with a conference plan.

One codebase runs three versions. The `FRAMEWORK` secret picks which one:

| `FRAMEWORK` | App name | Framework |
| --- | --- | --- |
| `MA` (default) | MA Full Circle Observation | DESE Model Classroom Teacher Rubric (June 2024) indicators and levels, Skillful Leader write-up |
| `NC` | NC Full Circle Observation | NC Educator Evaluation System teacher rubric, Standards I to V elements (IIa, IVc, ...) and NC levels (Not Demonstrated to Distinguished) |
| `NATIONAL` | National Full Circle Observation | InTASC Model Core Teaching Standards (S1 to S10) with general levels (Beginning, Developing, Proficient, Distinguished), for demos |

Each version is its own Replit project imported from this same repository, with its own `FRAMEWORK`, access codes, and AI connection. A fix pushed here reaches all three after each one pulls. Each version's framework lives in `shared/frameworks.ts`.

One screen, laid out like the Curriculum Analyzer:

- Sidebar: quick clicks for teacher (recent teachers are remembered), grade, subject, focus indicators, elements, or standards (two by default, up to 3), and lenses, plus an optional lesson upload or paste.
- Uploading the lesson gives 4 to 6 look-fors at the top of the main page.
- Main page: one large notes box. Each new line gets a time stamp (can be turned off).
- Draft feedback: claim, evidence, impact, and a drafted judgment (a level from that version's rubric plus a sentence) for each focus area, with evidence checks, a participation pattern, and a post-conference plan. Everything is labeled as a draft for the principal to review.

Lenses: Voice and Thinking, Seen Through a Behavior Label (both on by default), Multilingual Learners, Students with Disabilities (IEP and 504), Language-Based Learning Disabilities, and Beyond Done.

## Per-person access codes

- Make them at `/admin` in each version. A code only works in the version it was made in (NC codes start with NC, MA with MA, National with US).
- Each code has a label (who it's for), an end date (21 days by default), and a write-up allowance (15 by default). The admin list shows write-ups drafted, look-for runs, sign-ins, and last used.
- Turning a code off or deleting it ends access right away, even for a browser that's already signed in.
- A write-up that fails doesn't count against the allowance.
- Only a hash of each code is stored, plus its last four characters, so the full code shows once when it's made.

## Privacy

- Observations are saved only in the principal's browser (localStorage). The server stores no lesson text, notes, or write-ups. For per-person codes it stores only access metadata (label, dates, counts).
- Uploaded lesson files are sent for the planning step and not kept.
- Server logs record only AI stage, finish reason, and token counts, never lesson text, notes, or answers.
- Student names are kept out by design: the app asks for initials or seat numbers and flags labels that look like names.

## Secrets (Replit Secrets)

| Secret | What it's for |
| --- | --- |
| `FRAMEWORK` | `MA`, `NC`, or `NATIONAL`. Leave it out for MA |
| `APP_ACCESS_CODES` | One or more shared access codes, comma separated, for example `ma-pilot-2026`. These keep working alongside per-person codes |
| `ADMIN_PASSWORD` | Password for the `/admin` page, where you make per-person codes (8+ characters) |
| `SUPABASE_DATABASE_URL` | Connection string for the Supabase database that holds per-person codes (table `observation_codes`, see `migrations/`). The same value as `DATABASE_URL` in the Ways In demo project |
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

## Running on Replit

- Runtime: Node.js 22. The test runner requires Node.js 22.12 or newer.
- Use the **Run** button to start the `Start application` workflow (`npm run dev`).
- Express serves the app and API together on `0.0.0.0:5000`; Vite provides live reload in development.
- Set `APP_ACCESS_CODES` and `SESSION_SECRET` in Secrets before signing in.
- AI planning and write-ups also require either the managed Gemini variables listed above or a direct `GEMINI_API_KEY`. Do not enable `AI_MOCK` for real observations.
- AI runs through Replit AI Integrations. All AI calls live in `server/ai.ts`, which picks Gemini, then Anthropic, then OpenAI, whichever is connected. A free-tier AI Studio key has no Pro quota, so don't fall back to one without billing.
- To verify an installation, run `npm run typecheck`, `npm test`, and `npm run build`.
