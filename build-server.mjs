import { build } from "esbuild";

await build({
  entryPoints: ["server/index.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile: "dist/server.mjs",
  // Vite is only used in development and is loaded dynamically.
  external: ["vite", "@google/genai", "@anthropic-ai/sdk", "openai", "mammoth", "express", "pg"],
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  logLevel: "info",
});
