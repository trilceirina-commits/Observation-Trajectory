import { serverFramework } from "./framework.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createApp } from "./app.js";

const port = Number(process.env.PORT || 5000);
const here = path.dirname(fileURLToPath(import.meta.url));
const app = createApp();

if (process.env.NODE_ENV === "production") {
  // Built files sit next to the bundled server in dist/.
  const publicDir = path.resolve(here, "public");
  app.use(express.static(publicDir, { index: false, maxAge: "1h" }));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
  });
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: path.resolve(here, ".."),
    server: { middlewareMode: true, allowedHosts: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
}

app.listen(port, "0.0.0.0", () => {
  console.log(`${serverFramework().appName} running on port ${port}`);
});
