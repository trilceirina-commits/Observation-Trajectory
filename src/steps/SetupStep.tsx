import { useState } from "react";
import type { Update } from "../App";
import type { Observation } from "../lib/storage";
import type { LensId, PreAnalysis } from "../../shared/types";
import { INDICATORS, MAX_INDICATORS } from "../../shared/dese";
import { LENSES } from "../../shared/lenses";
import { postStream, readFileBase64 } from "../lib/api";
import { Button, Card, ErrorNote, Field, SectionTitle, Working } from "../components/ui";

const STANDARDS: Record<string, string> = {
  I: "Standard I: Curriculum, Planning, and Assessment",
  II: "Standard II: Teaching All Students",
  III: "Standard III: Family and Community Engagement",
  IV: "Standard IV: Professional Culture",
};

export function pickDefaultLookFors(pre: PreAnalysis): string[] {
  const gaps = pre.lookFors.filter(l => l.source === "gap").slice(0, 3);
  const strengths = pre.lookFors.filter(l => l.source === "strength").slice(0, 5 - gaps.length);
  return [...gaps, ...strengths].map(l => l.id);
}

export default function SetupStep({ obs, update, next }: { obs: Observation; update: Update; next: () => void }) {
  const s = obs.setup;
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<typeof s>) => update({ setup: { ...s, ...patch } });

  const toggleIndicator = (code: string) => {
    const on = s.focusIndicators.includes(code);
    if (on) set({ focusIndicators: s.focusIndicators.filter(c => c !== code) });
    else if (s.focusIndicators.length < MAX_INDICATORS) set({ focusIndicators: [...s.focusIndicators, code] });
  };
  const toggleLens = (id: LensId) => {
    set({ lenses: s.lenses.includes(id) ? s.lenses.filter(l => l !== id) : [...s.lenses, id] });
  };

  const hasLesson = Boolean(file) || s.lessonText.trim().length > 0;
  const ready = hasLesson && s.focusIndicators.length > 0;

  async function run() {
    setBusy(true);
    setError("");
    try {
      const body = file
        ? { setup: { ...s, lessonText: "" }, file: { name: file.name, mimeType: file.type, base64: await readFileBase64(file) } }
        : { setup: s };
      const pre = await postStream<PreAnalysis>("/api/pre", body);
      update({
        pre,
        lessonFileName: file?.name ?? "",
        selectedLookForIds: pickDefaultLookFors(pre),
        lensCard: null,
      });
      next();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <Card tint="white" className="flex flex-col gap-4">
        <SectionTitle sub="Use a label you'll recognize. It never leaves this browser except as part of a request to draft.">The observation</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Teacher">
            <input value={s.teacherLabel} onChange={e => set({ teacherLabel: e.target.value })} placeholder="Initials or a label" />
          </Field>
          <Field label="Observation date">
            <input type="date" value={s.date} onChange={e => set({ date: e.target.value })} />
          </Field>
          <Field label="Grade">
            <input value={s.grade} onChange={e => set({ grade: e.target.value })} placeholder="Grade 4" />
          </Field>
          <Field label="Content area">
            <input value={s.content} onChange={e => set({ content: e.target.value })} placeholder="ELA" />
          </Field>
        </div>
        <Field label="Professional practice goal (optional)" hint="From the teacher's educator plan, if you have it.">
          <textarea rows={3} value={s.practiceGoal} onChange={e => set({ practiceGoal: e.target.value })} />
        </Field>
        <Field label="Class context (optional)" hint="No student names. For example: 6 students receiving ELD services, co-taught block.">
          <textarea rows={3} value={s.classContext} onChange={e => set({ classContext: e.target.value })} />
        </Field>
      </Card>

      <Card tint="white" className="flex flex-col gap-4">
        <SectionTitle sub={`II-A and II-B come preselected since one lesson shows the most evidence for those. Choose up to ${MAX_INDICATORS}.`}>Focus indicators</SectionTitle>
        <div className="flex flex-col gap-4">
          {Object.entries(STANDARDS).map(([key, title]) => (
            <div key={key}>
              <p className="mb-2 text-sm font-semibold text-muted">{title}</p>
              <div className="flex flex-col gap-1.5">
                {INDICATORS.filter(i => i.code.split("-")[0] === key).map(i => {
                  const on = s.focusIndicators.includes(i.code);
                  const full = !on && s.focusIndicators.length >= MAX_INDICATORS;
                  return (
                    <label key={i.code} className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2 font-normal ${on ? "border-sage bg-sage-soft" : "border-line"} ${full ? "opacity-50" : ""}`}>
                      <input type="checkbox" className="mt-1" checked={on} disabled={full} onChange={() => toggleIndicator(i.code)} />
                      <span className="flex-1">
                        <span className="font-semibold">{i.code} {i.name}</span>
                        <span className="block text-xs text-muted">One lesson shows: {i.observable.toLowerCase()}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card tint="white" className="flex flex-col gap-3">
        <SectionTitle sub="Voice and Thinking and Seen Through a Behavior Label are on by default.">Lenses</SectionTitle>
        {LENSES.map(l => (
          <label key={l.id} className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2 font-normal ${s.lenses.includes(l.id) ? "border-sage bg-sage-soft" : "border-line"}`}>
            <input type="checkbox" className="mt-1" checked={s.lenses.includes(l.id)} onChange={() => toggleLens(l.id)} />
            <span>
              <span className="font-semibold">{l.name}</span>
              <span className="block text-sm text-muted">{l.short}</span>
            </span>
          </label>
        ))}
      </Card>

      <Card tint="white" className="flex flex-col gap-4">
        <SectionTitle sub="Upload a PDF or Word file, or paste the lesson. Take out any student names first.">The lesson</SectionTitle>
        <Field label="Upload a file">
          <input
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={e => setFile(e.target.files?.[0] ?? null)}
          />
        </Field>
        {file && (
          <p className="text-sm">Using <span className="font-semibold">{file.name}</span>. <button type="button" className="text-sage underline" onClick={() => setFile(null)}>Remove</button></p>
        )}
        {!file && obs.lessonFileName && (
          <p className="text-sm text-muted">The plan was built from {obs.lessonFileName}. Files aren't kept, so upload it again if you want to rebuild the plan.</p>
        )}
        <Field label="Or paste the lesson">
          <textarea rows={8} value={s.lessonText} disabled={Boolean(file)} onChange={e => set({ lessonText: e.target.value })} />
        </Field>
      </Card>

      <div className="flex flex-col gap-3 lg:col-span-2">
        {obs.pre && <p className="text-sm text-muted">Building the plan again replaces the current plan and your look-for picks.</p>}
        {busy && <Working message="Reading the lesson and building the pre-observation plan. This usually takes a minute or two." />}
        {error && <ErrorNote message={error} />}
        <div className="flex flex-wrap gap-3">
          <Button disabled={!ready || busy} onClick={run}>{obs.pre ? "Build the plan again" : "Build the pre-observation plan"}</Button>
          {obs.pre && <Button variant="secondary" onClick={next}>Go to the plan</Button>}
        </div>
      </div>
    </div>
  );
}
