import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Feedback, LensId, LookForResult } from "../shared/types";
import { INDICATORS, MAX_INDICATORS, indicatorLabel } from "../shared/dese";
import { LENSES } from "../shared/lenses";
import { postStream, readFileBase64 } from "./lib/api";
import {
  blankObservation, forgetTeacher, loadCurrent, loadTeachers, rememberTeacher, saveCurrent, timeStamp,
  type Observation,
} from "./lib/storage";
import { conferencePrepText, feedbackText } from "./lib/feedbackText";

const GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
const SUBJECTS = ["ELA", "Math", "Science", "Social Studies", "Arts", "World Languages", "PE and Health", "Other"];
const MAIN_INDICATORS = ["I-A", "I-B", "I-C", "II-A", "II-B", "II-C"];

type View = "notes" | "feedback";

export default function Workspace({ aiConfigured, onSignOut }: { aiConfigured: boolean; onSignOut: () => void }) {
  const [obs, setObs] = useState<Observation>(() => loadCurrent());
  const [teachers, setTeachers] = useState<string[]>(() => loadTeachers());
  const [file, setFile] = useState<File | null>(null);
  const [lookForBusy, setLookForBusy] = useState(false);
  const [lookForError, setLookForError] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [view, setView] = useState<View>(() => (loadCurrent().feedback ? "feedback" : "notes"));
  const [saveFailed, setSaveFailed] = useState(false);
  const [stamps, setStamps] = useState(true);
  const [showAllIndicators, setShowAllIndicators] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setSaveFailed(!saveCurrent(obs));
  }, [obs]);

  const s = obs.setup;
  const patch = (p: Partial<Observation>) => setObs(o => ({ ...o, ...p, updatedAt: new Date().toISOString() }));
  const setSetup = (p: Partial<Observation["setup"]>) => setObs(o => ({ ...o, setup: { ...o.setup, ...p }, updatedAt: new Date().toISOString() }));

  const toggleIndicator = (code: string) => {
    if (s.focusIndicators.includes(code)) setSetup({ focusIndicators: s.focusIndicators.filter(c => c !== code) });
    else if (s.focusIndicators.length < MAX_INDICATORS) setSetup({ focusIndicators: [...s.focusIndicators, code] });
  };
  const toggleLens = (id: LensId) => setSetup({ lenses: s.lenses.includes(id) ? s.lenses.filter(l => l !== id) : [...s.lenses, id] });

  async function getLookFors(useFile: File | null) {
    if (s.focusIndicators.length === 0) {
      setLookForError("Pick at least one focus indicator first.");
      return;
    }
    setLookForBusy(true);
    setLookForError("");
    setView("notes");
    try {
      const body = useFile
        ? { setup: { ...s, lessonText: "" }, file: { name: useFile.name, mimeType: useFile.type, base64: await readFileBase64(useFile) } }
        : { setup: s };
      const result = await postStream<LookForResult>("/api/look-fors", body);
      patch({ lookFors: result.lookFors, notInPlan: result.notInPlan, lessonFileName: useFile?.name ?? "" });
    } catch (err) {
      setLookForError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLookForBusy(false);
    }
  }

  async function draftFeedback() {
    if (s.focusIndicators.length === 0) {
      setFeedbackError("Pick at least one focus indicator in the sidebar first.");
      setView("feedback");
      return;
    }
    if (obs.feedback && !window.confirm("Drafting again replaces the current feedback. Your notes stay. Go ahead?")) return;
    setFeedbackBusy(true);
    setFeedbackError("");
    setView("feedback");
    if (s.teacherLabel.trim()) setTeachers(rememberTeacher(s.teacherLabel));
    try {
      const feedback = await postStream<Feedback>("/api/feedback", { setup: { ...s, lessonText: "" }, lookFors: obs.lookFors, notes: obs.notes });
      patch({ feedback });
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setFeedbackBusy(false);
    }
  }

  function startOver() {
    const hasWork = obs.notes.trim() || obs.feedback || obs.lookFors.length;
    if (hasWork && !window.confirm("Start a new observation? This erases the notes, look-fors, and feedback from this browser. Copy the write-up and your conference prep first if you need them.")) return;
    if (s.teacherLabel.trim()) setTeachers(rememberTeacher(s.teacherLabel));
    setObs(blankObservation({ focusIndicators: s.focusIndicators, lenses: s.lenses }));
    setFile(null);
    setLookForError("");
    setFeedbackError("");
    setView("notes");
  }

  function onNotesKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!stamps || e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    const el = e.currentTarget;
    // Change the text box directly so fast typing right after Enter isn't lost.
    el.setRangeText(`\n[${timeStamp()}] `, el.selectionStart, el.selectionEnd, "end");
    patch({ notes: el.value });
  }

  function onNotesChange(value: string) {
    // The very first thing typed gets a time stamp too.
    if (stamps && obs.notes === "" && value.trim() && !value.startsWith("[")) {
      patch({ notes: `[${timeStamp()}] ${value}` });
      return;
    }
    patch({ notes: value });
  }

  const noteWords = obs.notes.replace(/\[[^\]]*\]/g, "").trim().split(/\s+/).filter(Boolean).length;
  const canDraft = noteWords >= 5 && !feedbackBusy && s.focusIndicators.length > 0;
  const indicatorList = showAllIndicators ? INDICATORS : INDICATORS.filter(i => MAIN_INDICATORS.includes(i.code) || s.focusIndicators.includes(i.code));

  return (
    <div className="flex min-h-[100dvh] w-full flex-col overflow-hidden bg-paper md:flex-row">
      {/* Sidebar */}
      <aside className="flex w-full shrink-0 flex-col overflow-y-auto border-r border-line bg-card/40 md:h-[100dvh] md:w-[380px]">
        <div className="p-6 md:p-8">
          <h1 className="mb-1.5 font-serif text-[1.6rem] tracking-tight text-sage">Observation Trajectory</h1>
          <p className="mb-7 text-[0.85rem] leading-relaxed text-muted">
            Set up the visit, upload the lesson for look-fors, take notes, and draft claim, evidence, impact, and judgment.
          </p>

          <SideLabel>Teacher</SideLabel>
          <input
            className="w-full"
            placeholder="Initials or a label"
            value={s.teacherLabel}
            onChange={e => setSetup({ teacherLabel: e.target.value })}
          />
          {teachers.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {teachers.map(t => (
                <span key={t} className={`group inline-flex items-center rounded-full border text-xs ${s.teacherLabel === t ? "border-sage bg-sage text-white" : "border-line bg-white"}`}>
                  <button type="button" className="py-1 pl-2.5 pr-1.5" onClick={() => setSetup({ teacherLabel: t })}>{t}</button>
                  <button type="button" aria-label={`Remove ${t}`} className="pr-2 opacity-40 hover:opacity-100" onClick={() => setTeachers(forgetTeacher(t))}>x</button>
                </span>
              ))}
            </div>
          )}

          <SideLabel className="mt-6">Grade</SideLabel>
          <Chips options={GRADES} value={s.grade} onPick={g => setSetup({ grade: s.grade === g ? "" : g })} small />

          <SideLabel className="mt-6">Subject</SideLabel>
          <Chips options={SUBJECTS} value={s.content} onPick={c => setSetup({ content: s.content === c ? "" : c })} />

          <SideLabel className="mt-6" right={`${s.focusIndicators.length} of ${MAX_INDICATORS}`}>Focus indicators</SideLabel>
          <div className="flex flex-col gap-1.5">
            {indicatorList.map(i => {
              const on = s.focusIndicators.includes(i.code);
              const full = !on && s.focusIndicators.length >= MAX_INDICATORS;
              return (
                <button
                  key={i.code}
                  type="button"
                  disabled={full}
                  onClick={() => toggleIndicator(i.code)}
                  className={`rounded-lg border px-3 py-2 text-left text-sm transition ${on ? "border-sage bg-sage text-white" : "border-line bg-white hover:border-sage"} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <span className="font-semibold">{i.code}</span> {i.name}
                </button>
              );
            })}
          </div>
          <button type="button" className="mt-2 text-xs text-sage underline" onClick={() => setShowAllIndicators(!showAllIndicators)}>
            {showAllIndicators ? "Show fewer" : "Show Standards III and IV"}
          </button>

          <SideLabel className="mt-6">Lenses</SideLabel>
          <div className="flex flex-col gap-3 px-1">
            {LENSES.map(l => (
              <label key={l.id} className="group flex cursor-pointer items-start gap-3 font-normal">
                <input type="checkbox" className="mt-1 accent-[#3a6e3a]" checked={s.lenses.includes(l.id)} onChange={() => toggleLens(l.id)} />
                <span className="flex flex-col leading-tight">
                  <span className="text-[0.88rem] font-medium group-hover:text-sage">{l.name}</span>
                  <span className="mt-1 text-[0.75rem] text-muted">{l.short}</span>
                </span>
              </label>
            ))}
          </div>

          <SideLabel className="mt-7">Lesson (optional)</SideLabel>
          {file || obs.lessonFileName ? (
            <div className="flex items-center justify-between rounded-lg border border-sage/30 bg-sage-soft p-3">
              <span className="truncate text-sm font-medium">{file?.name ?? obs.lessonFileName}</span>
              <button type="button" className="text-xs text-sage underline" onClick={() => { setFile(null); patch({ lessonFileName: "" }); }}>Remove</button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-line bg-white p-5 text-muted transition hover:border-sage/50 hover:text-ink"
            >
              <span className="text-sm"><span className="font-medium text-sage">Upload the lesson</span> for look-fors</span>
              <span className="text-xs opacity-75">PDF, Word, or text, up to 10 MB</span>
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept=".pdf,.docx,.txt"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0] ?? null;
              e.target.value = "";
              if (!f) return;
              setFile(f);
              void getLookFors(f);
            }}
          />
          {!file && (
            <div className="mt-3">
              <button type="button" className="text-xs text-sage underline" onClick={() => setPasteOpen(!pasteOpen)}>
                {pasteOpen ? "Hide pasted lesson" : "Or paste the lesson"}
              </button>
              {pasteOpen && (
                <div className="mt-2 flex flex-col gap-2">
                  <textarea rows={6} className="w-full text-sm" value={s.lessonText} onChange={e => setSetup({ lessonText: e.target.value })} />
                  <button
                    type="button"
                    disabled={!s.lessonText.trim() || lookForBusy}
                    onClick={() => void getLookFors(null)}
                    className="rounded-md border border-sage bg-white py-2 text-sm font-medium text-sage hover:bg-sage-soft disabled:opacity-50"
                  >
                    Get look-fors
                  </button>
                </div>
              )}
            </div>
          )}
          {(file || s.lessonText.trim()) && obs.lookFors.length > 0 && !lookForBusy && (
            <button type="button" className="mt-2 block text-xs text-sage underline" onClick={() => void getLookFors(file)}>
              Refresh look-fors with my current choices
            </button>
          )}
          <p className="mt-3 text-xs leading-relaxed text-muted">Take out student names before uploading. Files aren't saved.</p>

          <button
            type="button"
            onClick={() => void draftFeedback()}
            disabled={!canDraft}
            className="mt-7 w-full rounded-lg bg-sage px-4 py-3.5 text-[0.95rem] font-medium text-white shadow transition hover:bg-sage/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {feedbackBusy ? "Drafting feedback..." : "Draft feedback from my notes"}
          </button>
          <button type="button" onClick={onSignOut} className="mt-4 text-xs text-muted hover:text-ink">Sign out</button>
        </div>
      </aside>

      {/* Main */}
      <main className="relative flex flex-1 flex-col overflow-y-auto md:h-[100dvh]">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line/60 bg-paper/85 px-6 py-3 backdrop-blur-md md:px-10">
          <div className="flex gap-1 rounded-lg border border-line bg-white p-1">
            <TabButton active={view === "notes"} onClick={() => setView("notes")}>Notes</TabButton>
            <TabButton active={view === "feedback"} disabled={!obs.feedback && !feedbackBusy && !feedbackError} onClick={() => setView("feedback")}>Feedback</TabButton>
          </div>
          <div className="flex items-center gap-2">
            {view === "feedback" && obs.feedback && <CopyWriteUp obs={obs} />}
            <HeaderButton onClick={startOver}>New observation</HeaderButton>
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[820px] flex-col gap-5 p-6 md:p-10">
          {!aiConfigured && <Alert>The AI connection isn't set up yet, so look-fors and feedback won't run. Notes still save.</Alert>}
          {saveFailed && <Alert>This browser isn't letting the app save. Keep this tab open, and copy your notes before closing it.</Alert>}

          {view === "notes" ? (
            <>
              <LookForPanel obs={obs} busy={lookForBusy} error={lookForError} />
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-serif text-2xl">Observation notes</h2>
                  <label className="flex items-center gap-2 text-sm font-normal text-muted">
                    <input type="checkbox" className="accent-[#3a6e3a]" checked={stamps} onChange={e => setStamps(e.target.checked)} />
                    Time stamp each new line
                  </label>
                </div>
                <textarea
                  ref={notesRef}
                  aria-label="Observation notes"
                  value={obs.notes}
                  onChange={e => onNotesChange(e.target.value)}
                  onKeyDown={onNotesKeyDown}
                  placeholder="Write what you see and hear. Quote the teacher and students when you can, and use initials or seat numbers for students."
                  className="min-h-[58vh] w-full resize-y p-4 text-[15px] leading-relaxed shadow-sm"
                />
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
                  <span>{noteWords} words · saved in this browser as you type</span>
                  <span>Write what you see and hear, not what it means yet.</span>
                </div>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => void draftFeedback()}
                  disabled={!canDraft}
                  className="rounded-lg bg-sage px-6 py-3 font-medium text-white shadow hover:bg-sage/90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {feedbackBusy ? "Drafting feedback..." : "Draft feedback from my notes"}
                </button>
              </div>
            </>
          ) : feedbackBusy ? (
            <Loading />
          ) : feedbackError ? (
            <div className="flex flex-col gap-4">
              <Alert title="Let's try that again">{feedbackError}</Alert>
              <div className="flex gap-2">
                <HeaderButton onClick={() => void draftFeedback()}>Try again</HeaderButton>
                <HeaderButton onClick={() => setView("notes")}>Back to notes</HeaderButton>
              </div>
            </div>
          ) : obs.feedback ? (
            <FeedbackView obs={obs} feedback={obs.feedback} onRedraft={() => void draftFeedback()} />
          ) : null}
        </div>
      </main>
    </div>
  );
}

function SideLabel({ children, className = "", right }: { children: ReactNode; className?: string; right?: string }) {
  return (
    <div className={`mb-2.5 flex items-center justify-between ${className}`}>
      <span className="text-xs font-bold uppercase tracking-wider text-muted">{children}</span>
      {right && <span className="text-[0.65rem] font-medium text-muted">{right}</span>}
    </div>
  );
}

function Chips({ options, value, onPick, small }: { options: string[]; value: string; onPick: (v: string) => void; small?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(o => (
        <button
          key={o}
          type="button"
          onClick={() => onPick(o)}
          className={`rounded-full border text-sm transition ${small ? "min-w-9 px-2.5 py-1" : "px-3 py-1"} ${value === o ? "border-sage bg-sage text-white" : "border-line bg-white hover:border-sage"}`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function TabButton({ active, disabled, onClick, children }: { active: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${active ? "bg-sage text-white" : "text-muted hover:text-ink"} disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {children}
    </button>
  );
}

function HeaderButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="rounded-md border border-line px-3 py-2 text-[0.75rem] font-bold uppercase tracking-wider text-muted transition hover:bg-card hover:text-ink">
      {children}
    </button>
  );
}

function CopyButtonLarge({ text, label, title }: { text: string; label: string; title: string }) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");
  return (
    <button
      type="button"
      title={title}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("copied");
        } catch {
          setState("error");
        }
        setTimeout(() => setState("idle"), 1800);
      }}
      className="rounded-md border border-line px-3 py-2 text-[0.75rem] font-bold uppercase tracking-wider text-sage transition hover:bg-card"
    >
      {state === "copied" ? "Copied" : state === "error" ? "Copy failed" : label}
    </button>
  );
}

function Alert({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <div className="rounded-lg border border-terra/30 bg-terra-soft p-4 text-sm" role="alert">
      {title && <p className="mb-1 font-semibold text-terra">{title}</p>}
      {children}
    </div>
  );
}

function LookForPanel({ obs, busy, error }: { obs: Observation; busy: boolean; error: string }) {
  if (busy) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-4 text-sm text-muted" role="status">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-sage border-t-transparent" />
        Reading the lesson for look-fors. This usually takes under a minute, and you can start your notes now.
      </div>
    );
  }
  if (error) return <Alert title="Let's try that again">{error}</Alert>;
  if (obs.lookFors.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line px-4 py-3 text-sm text-muted">
        Upload the lesson in the sidebar to get a few look-fors here, or just start writing.
      </p>
    );
  }
  return (
    <details open className="rounded-xl border border-sage/25 bg-sage-soft p-5">
      <summary className="cursor-pointer font-serif text-xl text-ink">What to look for</summary>
      <ol className="mt-3 flex flex-col gap-2.5">
        {obs.lookFors.map((l, i) => (
          <li key={i} className="flex gap-3">
            <span className="font-semibold text-sage">{i + 1}</span>
            <span>
              <span className="font-medium">{l.text}</span> <span className="text-xs text-muted">({l.indicator})</span>
              {l.why && <span className="block text-sm text-muted">{l.why}</span>}
            </span>
          </li>
        ))}
      </ol>
      {obs.notInPlan.length > 0 && (
        <p className="mt-3 border-t border-sage/20 pt-3 text-sm">
          <span className="font-semibold">Not in the plan: </span>{obs.notInPlan.join("; ")}
        </p>
      )}
    </details>
  );
}

function Loading() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center" role="status" aria-live="polite">
      <span className="mb-6 h-12 w-12 animate-spin rounded-full border-4 border-sage border-t-transparent" />
      <h3 className="mb-3 font-serif text-2xl">Drafting your feedback</h3>
      <p className="max-w-md text-muted">Reading your notes and organizing claim, evidence, impact, and judgment for each indicator. This usually takes a minute or two.</p>
    </div>
  );
}

function levelStyle(level: string): string {
  if (level === "Exemplary" || level === "Proficient") return "bg-sage-soft text-sage";
  if (level === "Needs Improvement" || level === "Unsatisfactory") return "bg-terra-soft text-terra";
  return "bg-card text-muted";
}

const WRITE_UP_TITLE = "Copies the write-up for the district template: each indicator's claim, evidence, impact, and judgment, plus the conference plan.";
const PREP_TITLE = "Copies your conference prep: the evidence checks, the participation pattern, and the conference plan. Paste it into your own notes, not the evaluation.";

function CopyWriteUp({ obs }: { obs: Observation }) {
  return <CopyButtonLarge text={feedbackText(obs)} label="Copy write-up" title={WRITE_UP_TITLE} />;
}

function CopyPrep({ obs }: { obs: Observation }) {
  return <CopyButtonLarge text={conferencePrepText(obs)} label="Copy conference prep" title={PREP_TITLE} />;
}

function FeedbackView({ obs, feedback, onRedraft }: { obs: Observation; feedback: Feedback; onRedraft: () => void }) {
  const f = feedback;
  const s = obs.setup;
  const hasFlags = f.flags.thinEvidence.length + f.flags.highInference.length + f.flags.normsCheck.length > 0;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-serif text-3xl">Feedback</h2>
          <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-xs font-semibold text-gold">Draft</span>
        </div>
        <p className="mt-1 text-sm text-muted">
          {[s.teacherLabel, s.grade && `Grade ${s.grade}`, s.content].filter(Boolean).join(" · ")}
        </p>
        <p className="mt-3 text-sm text-muted">Built only from your notes. Read it against what you saw, and change anything, especially the judgment, before it goes into the evaluation.</p>
        <SaveNote />
      </div>

      {f.blocks.map(b => (
        <section key={b.indicator} className="rounded-xl border border-line bg-white p-6 shadow-sm">
          <h3 className="mb-4 font-serif text-xl text-sage">{indicatorLabel(b.indicator)}</h3>
          <Part label="Claim">{b.claim || <span className="text-muted">Not enough in the notes.</span>}</Part>
          <Part label="Evidence">
            {b.evidence.length ? (
              <ul className="flex flex-col gap-1.5">
                {b.evidence.map((e, i) => <li key={i} className="border-l-2 border-line pl-3">{e}</li>)}
              </ul>
            ) : <span className="text-muted">No evidence in the notes.</span>}
          </Part>
          <Part label="Impact">{b.impact}</Part>
          <Part label="Judgment" last>
            <span className={`mb-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${levelStyle(b.judgmentLevel)}`}>{b.judgmentLevel}</span>
            <span className="block">{b.judgment}</span>
          </Part>
        </section>
      ))}

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-card/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">That's the write-up for the observation (Copy write-up also brings the conference plan along). Everything below is for you, to check your evidence and get ready for the conversation with the teacher.</p>
        <div className="flex shrink-0 flex-wrap gap-2">
          <CopyWriteUp obs={obs} />
          <CopyPrep obs={obs} />
        </div>
      </div>

      {hasFlags && (
        <section className="rounded-xl border border-gold/30 bg-gold-soft p-6">
          <h3 className="mb-1 font-serif text-xl">Check your evidence</h3>
          <p className="mb-4 text-sm text-muted">Worth a second look before this goes anywhere.</p>
          {f.flags.highInference.length > 0 && (
            <div className="mb-4">
              <p className="mb-1 text-sm font-semibold">Notes that state a conclusion</p>
              <ul className="flex flex-col gap-2 text-sm">
                {f.flags.highInference.map((h, i) => (
                  <li key={i}><span className="italic">"{h.note}"</span><span className="block text-muted">{h.question}</span></li>
                ))}
              </ul>
            </div>
          )}
          {f.flags.normsCheck.length > 0 && <FlagList title="Norms check" items={f.flags.normsCheck} />}
          {f.flags.thinEvidence.length > 0 && <FlagList title="Thin evidence" items={f.flags.thinEvidence} />}
        </section>
      )}

      {f.participationPattern && (
        <section className="rounded-xl border border-line bg-white p-6">
          <h3 className="mb-2 font-serif text-xl">Participation pattern</h3>
          <p>{f.participationPattern}</p>
        </section>
      )}

      <section className="rounded-xl border border-sage/25 bg-sage-soft p-6">
        <h3 className="mb-3 font-serif text-xl">Post-observation conference</h3>
        <p className="mb-3"><span className="font-semibold">Open with: </span>{f.conference.opening}</p>
        {f.conference.points.length > 0 && (
          <>
            <p className="text-sm font-semibold">Talk about</p>
            <ul className="mb-3 list-disc pl-5">{f.conference.points.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </>
        )}
        {f.conference.nextSteps.length > 0 && (
          <>
            <p className="text-sm font-semibold">Possible next steps</p>
            <ul className="list-disc pl-5">{f.conference.nextSteps.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        <CopyPrep obs={obs} />
        <HeaderButton onClick={onRedraft}>Draft again</HeaderButton>
      </div>
    </div>
  );
}

function SaveNote() {
  return (
    <details className="mt-3 rounded-lg border border-line bg-white px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold text-ink">Saved in this browser only. What that means</summary>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-muted">
        <li>Your choices, notes, look-fors, and this feedback stay in this browser on this computer, and nowhere else. Nothing is kept on a server.</li>
        <li>If you leave the tab open, or close the tab or the whole browser by accident, it'll all be here when you come back to this page.</li>
        <li>It won't be there on a different computer or a different browser, and a private or incognito window forgets everything when it closes.</li>
        <li>Clicking New observation or clearing your browsing history erases it. Only one observation is kept at a time, so copy the write-up and your prep before you start the next one.</li>
        <li>Uploaded lesson files aren't saved, only the look-fors they produced.</li>
      </ul>
    </details>
  );
}

function Part({ label, children, last }: { label: string; children: ReactNode; last?: boolean }) {
  return (
    <div className={last ? "" : "mb-4"}>
      <p className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">{label}</p>
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}

function FlagList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mb-4">
      <p className="mb-1 text-sm font-semibold">{title}</p>
      <ul className="list-disc pl-5 text-sm">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  );
}
