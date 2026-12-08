import { useCallback, useEffect, useState } from "react";
import { ApiError, getJson, postJson } from "./lib/api";
import { Button, Card, Field } from "./components/ui";
import { fw, setFramework } from "./lib/framework";

type Session = { configured: boolean; storeConfigured: boolean; signedIn: boolean; framework: string };
type Code = {
  id: string; label: string; codeHint: string; createdAt: string; expiresAt: string;
  draftLimit: number; draftsUsed: number; lookForsUsed: number; signIns: number;
  firstUsedAt: string | null; lastUsedAt: string | null; disabled: boolean; status: string;
};

const day = (iso: string | null) => iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Not yet";
const when = (iso: string | null) => iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Not yet";

export default function Admin() {
  const [session, setSession] = useState<Session | null>(null);
  const load = useCallback(() => {
    getJson<Session>("/api/admin/session").then(s => { setFramework(s.framework); setSession(s); }).catch(() => setSession(null));
  }, []);
  useEffect(load, [load]);

  if (!session) return null;
  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-sage">Access codes</h1>
          <p className="mt-1 text-sm text-muted">{fw().appName}. Codes made here only work in this version.</p>
        </div>
        <div className="flex gap-2">
          <a className="text-sm text-muted underline" href="/">Back to the app</a>
          {session.signedIn && (
            <Button variant="quiet" onClick={() => postJson("/api/admin/logout", {}).finally(load)}>Sign out</Button>
          )}
        </div>
      </div>
      <div className="mt-8">
        {!session.configured ? (
          <Card tint="gold">
            <p className="font-semibold">The admin page isn't turned on yet.</p>
            <p className="mt-1 text-sm">In this Replit project, open Secrets and add ADMIN_PASSWORD (8 or more characters), then Republish.</p>
          </Card>
        ) : !session.signedIn ? (
          <Login onDone={load} />
        ) : !session.storeConfigured ? (
          <Card tint="gold">
            <p className="font-semibold">Per-person codes need the database connection.</p>
            <p className="mt-1 text-sm">In this Replit project, open Secrets and add SUPABASE_DATABASE_URL, then Republish. Shared codes in APP_ACCESS_CODES keep working either way.</p>
          </Card>
        ) : (
          <Codes />
        )}
      </div>
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Card tint="white" className="max-w-md">
      <form
        className="flex flex-col gap-3"
        onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await postJson("/api/admin/login", { password });
            onDone();
          } catch (err) {
            setError(err instanceof Error ? err.message : "That didn't work.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Admin password">
          <input type="password" aria-label="Admin password" value={password} onChange={e => setPassword(e.target.value)} autoFocus />
        </Field>
        <Button type="submit" disabled={busy || !password}>{busy ? "Checking..." : "Sign in"}</Button>
        {error && <p className="text-sm text-terra">{error}</p>}
      </form>
    </Card>
  );
}

function Codes() {
  const [codes, setCodes] = useState<Code[] | null>(null);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ code: string; label: string } | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; action: "disable" | "delete" } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/codes");
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new ApiError(r.status, data.error ?? "We couldn't load the code list.");
      setCodes(data.codes);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't load the code list.");
      if (err instanceof ApiError && err.status === 401) window.location.reload();
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function act(id: string, action: "disable" | "delete") {
    try {
      await postJson(`/api/admin/codes/${id}/${action}`, {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Please try again.");
    }
    setConfirm(null);
    void refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <CreateForm onCreated={(code, label) => { setCreated({ code, label }); void refresh(); }} />
      {created && <NewCode {...created} onDismiss={() => setCreated(null)} />}
      {error && <p className="text-sm text-terra" role="alert">{error}</p>}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl">Codes</h2>
          <Button variant="quiet" onClick={() => void refresh()}>Refresh</Button>
        </div>
        {codes === null ? null : codes.length === 0 ? (
          <p className="text-sm text-muted">No codes yet. Make one above for the first person you want to invite.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {codes.map(c => (
              <li key={c.id}>
                <Card tint="white">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{c.label}</p>
                      <p className="mt-0.5 text-sm text-muted">Last four: {c.codeHint} · {c.status} · made {day(c.createdAt)}, ends {day(c.expiresAt)}</p>
                    </div>
                    {confirm?.id === c.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm">{confirm.action === "delete" ? "Delete this code for good?" : "Turn this code off now?"}</span>
                        <Button variant="danger" onClick={() => void act(c.id, confirm.action)}>Yes</Button>
                        <Button variant="quiet" onClick={() => setConfirm(null)}>Cancel</Button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        {!c.disabled && <Button variant="secondary" onClick={() => setConfirm({ id: c.id, action: "disable" })}>Turn off</Button>}
                        <Button variant="quiet" onClick={() => setConfirm({ id: c.id, action: "delete" })}>Delete</Button>
                      </div>
                    )}
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <Stat label="Write-ups drafted" value={`${c.draftsUsed} of ${c.draftLimit}`} />
                    <Stat label="Look-for runs" value={String(c.lookForsUsed)} />
                    <Stat label="Sign-ins" value={String(c.signIns)} />
                    <Stat label="Last used" value={when(c.lastUsedAt)} />
                  </dl>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5">{value}</dd>
    </div>
  );
}

function CreateForm({ onCreated }: { onCreated: (code: string, label: string) => void }) {
  const [label, setLabel] = useState("");
  const [limit, setLimit] = useState("15");
  const [days, setDays] = useState("21");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Card tint="white">
      <h2 className="text-xl">Make a code</h2>
      <form
        className="mt-4 grid gap-4 sm:grid-cols-[2fr_1fr_1fr]"
        onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const r = await postJson<{ code: string; record: Code }>("/api/admin/codes", { label, draftLimit: Number(limit), days: Number(days) });
            onCreated(r.code, r.record.label);
            setLabel("");
          } catch (err) {
            setError(err instanceof Error ? err.message : "We couldn't make the code. Please try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Who is it for?">
          <input aria-label="Label" value={label} maxLength={160} onChange={e => setLabel(e.target.value)} placeholder="Name, school or district" />
        </Field>
        <Field label="Write-ups allowed">
          <input aria-label="Write-ups allowed" type="number" min={1} max={10000} value={limit} onChange={e => setLimit(e.target.value)} />
        </Field>
        <Field label="Days it lasts">
          <input aria-label="Days it lasts" type="number" min={1} max={730} value={days} onChange={e => setDays(e.target.value)} />
        </Field>
        <div className="sm:col-span-3">
          <Button type="submit" disabled={busy || !label.trim()}>{busy ? "Making..." : "Make code"}</Button>
          {error && <p className="mt-2 text-sm text-terra">{error}</p>}
        </div>
      </form>
    </Card>
  );
}

function NewCode({ code, label, onDismiss }: { code: string; label: string; onDismiss: () => void }) {
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");
  return (
    <Card tint="sage">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">New code for {label}</p>
          <p className="mt-1 text-sm">Copy it now and paste it into your tracker. For privacy, the full code only shows this once.</p>
        </div>
        <Button variant="quiet" onClick={onDismiss} aria-label="Dismiss new code">Done</Button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <code className="select-all rounded-md border border-line bg-white px-4 py-2 font-mono text-lg tracking-wider">{code}</code>
        <Button onClick={async () => {
          try { await navigator.clipboard.writeText(code); setCopied("ok"); } catch { setCopied("fail"); }
        }}>{copied === "ok" ? "Copied" : "Copy code"}</Button>
      </div>
      {copied === "fail" && <p className="mt-2 text-sm text-terra">Copy didn't work. Select the code and copy it by hand.</p>}
    </Card>
  );
}
