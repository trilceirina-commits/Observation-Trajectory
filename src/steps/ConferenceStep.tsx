import type { Update } from "../App";
import type { Observation } from "../lib/storage";
import { conferenceText } from "../lib/writeup";
import { Card, CopyButton, DraftTag, Field, SectionTitle } from "../components/ui";

export default function ConferenceStep({ obs, update }: { obs: Observation; update: Update }) {
  const c = obs.post?.conference;
  if (!c) return <Card><p>Draft the write-up first, and the conference plan will be here.</p></Card>;
  const setConference = (patch: Partial<typeof c>) => {
    if (!obs.post) return;
    update({ post: { ...obs.post, conference: { ...c, ...patch } } });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <h2 className="text-3xl">Post-observation conference</h2>
        <DraftTag />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card tint="white" className="flex flex-col gap-4">
          <SectionTitle sub="Edit anything here so it sounds like you.">Conference plan</SectionTitle>
          <Field label="Opening question">
            <textarea rows={2} value={c.opening} onChange={e => setConference({ opening: e.target.value })} />
          </Field>
          <Field label="Conversation points" hint="One per line, each tied to evidence.">
            <textarea rows={5} value={c.points.join("\n")} onChange={e => setConference({ points: e.target.value.split("\n") })} />
          </Field>
          <Field label="Possible next steps" hint="One per line.">
            <textarea rows={3} value={c.nextSteps.join("\n")} onChange={e => setConference({ nextSteps: e.target.value.split("\n") })} />
          </Field>
        </Card>
        <div className="flex flex-col gap-6">
          {obs.preconferenceNotes.trim() && (
            <Card>
              <SectionTitle>From the pre-conference</SectionTitle>
              <p className="whitespace-pre-wrap text-sm">{obs.preconferenceNotes}</p>
            </Card>
          )}
          <Card tint="sage">
            <Field label="Next steps you agreed on" hint="What the teacher is going to try, and when you'll check back.">
              <textarea rows={6} value={obs.agreedNextSteps} onChange={e => update({ agreedNextSteps: e.target.value })} />
            </Field>
          </Card>
          <div><CopyButton text={conferenceText(obs)} label="Copy the conference plan" /></div>
        </div>
      </div>
    </div>
  );
}
