export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const CONNECTION_ERROR = "The connection dropped before the answer came back. Your work is still here. Let's try that again.";

/** POST and wait for the single result event. Heartbeats carry no content. */
export async function postStream<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, CONNECTION_ERROR);
  }
  if (!response.headers.get("content-type")?.includes("text/event-stream")) {
    const data = await response.json().catch(() => null);
    if (response.status === 401 || (response.status === 403 && data?.ended)) window.dispatchEvent(new Event("access-changed"));
    if (response.ok && data && "data" in data) return data.data as T;
    throw new ApiError(response.status, typeof data?.error === "string" ? data.error : CONNECTION_ERROR);
  }
  if (!response.body) throw new ApiError(502, CONNECTION_ERROR);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, "\n");
      let cut: number;
      while ((cut = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        const lines = frame.split("\n");
        const event = lines.find(l => l.startsWith("event:"))?.slice(6).trim();
        if (event !== "result" && event !== "error") continue;
        const payload = JSON.parse(lines.filter(l => l.startsWith("data:")).map(l => l.slice(5).trimStart()).join("\n"));
        if (event === "error") throw new ApiError(payload.status ?? 502, payload.error ?? CONNECTION_ERROR);
        return payload.data as T;
      }
      if (done) throw new ApiError(502, CONNECTION_ERROR);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, CONNECTION_ERROR);
  } finally {
    reader.cancel().catch(() => {});
  }
}

export async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  return r.json() as Promise<T>;
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, data.error ?? "Something went wrong.");
  return data as T;
}

export function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(file);
  });
}
