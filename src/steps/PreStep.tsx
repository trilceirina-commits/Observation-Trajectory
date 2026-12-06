import type { Update } from "../App";
import type { Observation } from "../lib/storage";
import { indicatorLabel } from "../../shared/dese";
import { MAX_PINNED, useLensCard } from "../lib/lensCard";
import { Button, Card, CopyButton, DraftTag, ErrorNote, SectionTitle, Working } from "../components/ui";

export default function PreStep({ obs, update, next, skipTo }: { obs: Observation; update: Update; next: () => void; skipTo: () => void }) {
  const pre = obs.pre;
  const lens = useLensCard(obs, (card) => { update({ lensCard: card }); skipTo(); });
  if (!pre) return <Card><p>Build the plan on the Setup step first.</p></Card>;

  const pickedCount = obs.selectedLookForIds.length;
  const toggle = (id: string) => {
    const on = obs.selectedLookForIds.includes(id);
    if (on) update({ selectedLookForIds: obs.selectedLookForIds.filter(x => x !== id), lensCard: null });
    else if (pickedCount < MAX_PINNED) update({ selectedLookForIds: [...obs.selectedLookForIds, id], lensCard: null });
  };
  const editLookFor = (id: string, text: string) => {
    update({ pre: { ...pre, lookFors: pre.lookFors.map(l => (l.id === id ? { ...l, text } : l)) }, lensCard: null });
  };

  const questionsText = pre.conferenceQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n");
  const promptsText = pre.reflectionPrompts.map((q, i) => `${i + 1}. ${q}`).join("\n");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <h2 className="text-3xl">Pre-observation plan</h2>
        <DraftTag />
      </div>
      <p className="max-w-3xl text-muted">This is a starting point for walking in prepared and curious. It doesn't evaluate the teacher, and anything here can turn out differently in the room.</p>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card tint="sage">
          <SectionTitle>What this lesson does well</SectionTitle>
          <ul className="flex flex-col gap-3">
            {pre.strengths.map((st, i) => (
              <li key={i}>
                <p>{st.text}</p>
                <p className="text-xs text-muted">{indicatorLabel(st.indicator)}</p>
              </li>
            ))}
          </ul>
        </Card>
        <Card tint="terra">
          <SectionTitle>Where access gaps may show up</SectionTitle>
          <ul className="flex flex-col gap-3">
            {pre.gaps.map((g, i) => (
              <li key={i}>
                <p className="font-semibold">{g.moment}</p>
                <p className="text-sm"><span className="text-muted">Who: </span>{g.who}</p>
                <p className="text-sm"><span className="text-muted">Why: </span>{g.why}</p>
                <p className="text-xs text-muted">{indicatorLabel(g.indicator)}</p>
              </li>
            ))}
          </ul>
          {pre.notInPlan.length > 0 && (
            <div className="mt-4 border-t border-terra/20 pt-3">
              <p className="text-sm font-semibold">Not in the plan, worth asking about</p>
              <ul className="mt-1 list-disc pl-5 text-sm">
                {pre.notInPlan.map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            </div>
          )}
        </Card>
      </div>

      <Card tint="white">
        <SectionTitle sub={`Pick up to ${MAX_PINNED} to pin beside your notes. You can rewrite any of them. ${pickedCount} picked.`}>What you might see</SectionTitle>
        <ul className="flex flex-col gap-2">
          {pre.lookFors.map(l => {
            const on = obs.selectedLookForIds.includes(l.id);
            const full = !on && pickedCount >= MAX_PINNED;
            return (
              <li key={l.id} className={`flex items-start gap-3 rounded-md border px-3 py-2 ${on ? "border-sage bg-sage-soft" : "border-line"}`}>
                <input type="checkbox" aria-label="Pin this look-for" className="mt-3" checked={on} disabled={full} onChange={() => toggle(l.id)} />
                <div className="flex flex-1 flex-col gap-1">
                  <textarea rows={1} className="w-full" value={l.text} onChange={e => editLookFor(l.id, e.target.value)} />
                  <p className="text-xs text-muted">{indicatorLabel(l.indicator)} · from a {l.source === "gap" ? "possible gap" : "strength"}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card tint="white">
          <SectionTitle>Questions for the pre-conference</SectionTitle>
          <ol className="list-decimal pl-5">
            {pre.conferenceQuestions.map((q, i) => <li key={i} className="mb-2">{q}</li>)}
          </ol>
          <div className="mt-3"><CopyButton text={questionsText} label="Copy questions" /></div>
        </Card>
        <Card tint="white">
          <SectionTitle sub="Send these ahead if you'd like. It's also a natural place to let the teacher know AI helps you plan and draft.">Teacher self-reflection prompts</SectionTitle>
          <ol className="list-decimal pl-5">
            {pre.reflectionPrompts.map((q, i) => <li key={i} className="mb-2">{q}</li>)}
          </ol>
          <div className="mt-3"><CopyButton text={promptsText} label="Copy prompts" /></div>
        </Card>
      </div>

      {lens.busy && <Working message="Making your lens card." />}
      {lens.error && <ErrorNote message={lens.error} />}
      <div className="flex flex-wrap gap-3">
        <Button disabled={pickedCount === 0} onClick={next}>Next: pre-conference</Button>
        <Button variant="secondary" disabled={!lens.canMake || lens.busy} onClick={lens.make}>No pre-conference, make the lens card</Button>
      </div>
    </div>
  );
}
