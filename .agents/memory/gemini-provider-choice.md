---
name: Gemini provider choice
description: The app uses Replit's managed Gemini integration on the Pro model
---

The app runs on Replit's managed Gemini integration with the default Pro model (gemini-3.1-pro-preview), billed through Replit, matching the Curriculum Analyzer.

**Why:** A free-tier AI Studio key had zero Pro quota, and Flash Lite was too light for the nuanced parts of the write-up (high-inference flags, norms check, behavior-label language). The owner chose the Replit integration over Google billing.

**How to apply:** Don't set GEMINI_MODEL or switch to a lighter model without asking the owner. Don't edit app code through the agent; the owner makes code changes outside Replit and pulls them.
