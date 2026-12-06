---
name: Gemini provider choice
description: Why the imported app uses a lighter Gemini model rather than the original Pro default
---

Prefer a Gemini option that works within the user's existing quota rather than assuming they want to enable paid Google billing.

**Why:** During import setup, the original Pro model reported zero free-tier quota. The user chose to check a free-tier alternative instead of enabling billing. A Flash Lite request and a fictional lesson planning check succeeded.

**How to apply:** Preserve that choice when adjusting AI configuration. Recheck availability when changing models; appearing in Google's model list does not guarantee a model accepts generation requests or has quota. Do not promise that successful requests guarantee future free usage.
