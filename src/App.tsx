import { useCallback, useEffect, useState } from "react";
import { blankObservation, loadAll, saveAll, STEPS, type Observation } from "./lib/storage";
import { getJson, postJson } from "./lib/api";
import { Button, Card, ErrorNote } from "./components/ui";
import { indicatorLabel } from "../shared/dese";
import SetupStep from "./steps/SetupStep";
import PreStep from "./steps/PreStep";
import PreConferenceStep from "./steps/PreConferenceStep";
import NotesStep from "./steps/NotesStep";
import PostStep from "./steps/PostStep";
import ConferenceStep from "./steps/ConferenceStep";

const OPEN_KEY = "observation-trajectory:open";

export type Update = (patch: Partial<Observation>) => void;

export default function App() {
  const [access, setAccess] = useState<boolean | null>(null);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [list, setList] = useState<Observation[]>(() => loadAll());
  const [openId, setOpenIdState] = useState<string | null>(() => {
    try { return window.localStorage.getItem(OPEN_KEY); } catch { return null; }
  });
  const setOpenId = useCallback((id: string | null) => {
    setOpenIdState(id);
    try {
      if (id) window.localStorage.setItem(OPEN_KEY, id);
      else window.localStorage.removeItem(OPEN_KEY);
    } catch { /* storage unavailable */ }
  }, []);
  const [saveFailed, setSaveFailed] = useState(false);

  const checkAccess = useCallback(() => {
    getJson<{ access: boolean; aiConfigured: boolean }>("/api/access")
      .then(r => { setAccess(r.access); setAiConfigured(r.aiConfigured); })
      .catch(() => setAccess(false));
  }, []);

  useEffect(() => {
    checkAccess();
    window.addEventListener("access-changed", checkAccess);
    return () => window.removeEventListener("access-changed", checkAccess);
  }, [checkAccess]);

  useEffect(() => {
    setSaveFailed(!saveAll(list));
  }, [list]);

  const open = list.find(o => o.id === openId) ?? null;

  const update: Update = useCallback((patch) => {
    setList(prev => prev.map(o => (o.id === openId ? { ...o, ...patch, updatedAt: new Date().toISOString() } : o)));
  }, [openId]);

  if (access === null) return null;
  if (!access) return <AccessGate onDone={checkAccess} />;

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <button type="button" className="text-left" onClick={() => setOpenId(null)}>
            <h1 className="text-2xl">Observation Trajectory</h1>
            <p className="text-sm text-muted">Plan, observe, and draft a formal observation write-up, with lenses on who has access to the learning.</p>
          </button>
          <Button variant="quiet" onClick={() => postJson("/api/access/sign-out", {}).finally(checkAccess)}>Sign out</Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {!aiConfigured && (
          <div className="mb-6"><ErrorNote message="The AI connection isn't set up yet, so the planning and drafting steps won't run. Notes still work." /></div>
        )}
        {saveFailed && (
          <div className="mb-6"><ErrorNote message="This browser isn't letting the app save. Keep this tab open, and copy anything you need before closing it." /></div>
        )}
        {open ? (
          <ObservationView obs={open} update={update} onBack={() => setOpenId(null)} />
        ) : (
          <Home
            list={list}
            onNew={() => { const o = blankObservation(); setList(prev => [o, ...prev]); setOpenId(o.id); }}
            onOpen={setOpenId}
            onDelete={(id) => setList(prev => prev.filter(o => o.id !== id))}
          />
        )}
      </main>
    </div>
  );
}

function AccessGate({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <Card tint="white" className="w-full max-w-md">
        <h1 className="text-2xl">Observation Trajectory</h1>
        <p className="mt-2 text-sm text-muted">Enter the access code you were given.</p>
        <form
          className="mt-5 flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await postJson("/api/access", { code });
              onDone();
            } catch (err) {
              setError(err instanceof Error ? err.message : "That code didn't work.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <input aria-label="Access code" value={code} onChange={e => setCode(e.target.value)} autoFocus />
          <Button type="submit" disabled={busy || !code.trim()}>{busy ? "Checking..." : "Continue"}</Button>
          {error && <p className="text-sm text-terra">{error}</p>}
        </form>
      </Card>
    </div>
  );
}

function Home({ list, onNew, onOpen, onDelete }: {
  list: Observation[]; onNew: () => void; onOpen: (id: string) => void; onDelete: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl">Your observations</h2>
          <p className="mt-1 max-w-2xl text-muted">
            Each observation moves through six steps, from the lesson plan to the post-conference. Everything you enter stays in this browser on this laptop, and nothing is saved on a server.
          </p>
        </div>
        <Button onClick={onNew}>Start a new observation</Button>
      </div>
      {list.length === 0 ? (
        <Card><p className="text-muted">No observations yet. Start one when you have the lesson plan in hand.</p></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map(o => (
            <Card key={o.id} tint="white" className="flex flex-col gap-3">
              <div>
                <p className="font-semibold">{o.setup.teacherLabel || "Untitled observation"}</p>
                <p className="text-sm text-muted">
                  {[o.setup.grade, o.setup.content, o.setup.date].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-1 text-sm text-muted">{o.setup.focusIndicators.map(indicatorLabel).join(", ")}</p>
              </div>
              <p className="text-sm"><span className="rounded-full bg-sage-soft px-2 py-0.5 text-sage">Step {o.step + 1}: {STEPS[o.step]}</span></p>
              <div className="flex gap-2">
                <Button onClick={() => onOpen(o.id)}>Open</Button>
                <Button variant="quiet" onClick={() => { if (window.confirm("Delete this observation? This can't be undone.")) onDelete(o.id); }}>Delete</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <p className="text-sm text-muted">
        Use initials or seat numbers for students, never names. Clearing this browser's data removes your observations, so copy your write-ups into the district template when they're done.
      </p>
    </div>
  );
}

function ObservationView({ obs, update, onBack }: { obs: Observation; update: Update; onBack: () => void }) {
  const go = (step: number) => { update({ step }); window.scrollTo({ top: 0 }); };
  const reachable = (i: number) => {
    if (i === 0) return true;
    if (i === 1) return Boolean(obs.pre);
    if (i <= 3) return Boolean(obs.pre) || obs.notes.length > 0;
    if (i === 4) return obs.notes.length > 0 || Boolean(obs.post);
    return Boolean(obs.post);
  };
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="quiet" onClick={onBack}>Back to all observations</Button>
        <p className="text-sm text-muted">{obs.setup.teacherLabel || "Untitled observation"}{obs.setup.date ? ` · ${obs.setup.date}` : ""}</p>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((name, i) => (
          <button
            key={name}
            type="button"
            disabled={!reachable(i)}
            onClick={() => go(i)}
            className={`rounded-full border px-3 py-1.5 text-sm transition ${
              obs.step === i ? "border-sage bg-sage text-white" : "border-line bg-white text-ink hover:border-sage disabled:cursor-not-allowed disabled:opacity-40"
            }`}
          >
            {i + 1}. {name}
          </button>
        ))}
      </nav>
      {obs.step === 0 && <SetupStep obs={obs} update={update} next={() => go(1)} />}
      {obs.step === 1 && <PreStep obs={obs} update={update} next={() => go(2)} skipTo={() => go(3)} />}
      {obs.step === 2 && <PreConferenceStep obs={obs} update={update} next={() => go(3)} />}
      {obs.step === 3 && <NotesStep obs={obs} update={update} next={() => go(4)} />}
      {obs.step === 4 && <PostStep obs={obs} update={update} next={() => go(5)} />}
      {obs.step === 5 && <ConferenceStep obs={obs} update={update} />}
    </div>
  );
}
