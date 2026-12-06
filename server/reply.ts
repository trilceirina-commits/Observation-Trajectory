import type { Request, Response } from "express";

/**
 * AI calls can take a minute or two. When the browser asks for an event
 * stream, keep the connection alive with a comment every 10 seconds and send
 * one final "result" or "error" event. Heartbeats never carry AI text.
 */
export function createReply(req: Request, res: Response) {
  const streaming = req.get("accept")?.split(",")
    .some(v => v.trim().split(";")[0] === "text/event-stream") ?? false;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let disconnected = false;
  res.once("close", () => {
    if (!res.writableEnded) disconnected = true;
  });
  const cleanup = () => {
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = undefined;
  };
  if (streaming) {
    res.status(200).set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    res.write(": connected\n\n");
    heartbeat = setInterval(() => {
      if (!res.destroyed && !res.writableEnded) res.write(": working\n\n");
    }, 10_000);
    heartbeat.unref();
    res.once("close", cleanup);
    res.once("finish", cleanup);
  }
  function send(status: number, data: unknown) {
    cleanup();
    if (res.destroyed || res.writableEnded) return;
    if (!streaming) {
      res.status(status).json(data);
      return;
    }
    const payload = status < 400 ? data : { status, ...(data as object) };
    res.end(`event: ${status < 400 ? "result" : "error"}\ndata: ${JSON.stringify(payload)}\n\n`);
  }
  return {
    get closed() {
      return disconnected || res.destroyed;
    },
    success: (data: unknown) => send(200, { data }),
    error: (status: number, error: string) => send(status, { error }),
  };
}
