import type { Update } from "../App";
import type { Observation } from "../lib/storage";
import { useLensCard, lensCardText } from "../lib/lensCard";
import { Button, Card, CopyButton, ErrorNote, Field, SectionTitle, Working } from "../components/ui";

export default function PreConferenceStep({ obs, update, next }: { obs: Observation; update: Update; next: () => void }) {
  const lens = useLensCard(obs, (card) => { update({ lensCard: card }); next(); });
  const questions = obs.pre?.conferenceQuestions ?? [];

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-3xl">Pre-observation conference</h2>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card tint="white" className="flex flex-col gap-4">
          <Field label="What the teacher shared" hint="What they're trying, what they want feedback on, anything about the class that changes the plan. No student names.">
            <textarea
              rows={12}
              value={obs.preconferenceNotes}
              onChange={e => update({ preconferenceNotes: e.target.value, lensCard: null })}
            />
          </Field>
        </Card>
        <Card>
          <SectionTitle>Your questions</SectionTitle>
          <ol className="list-decimal pl-5 text-sm">
            {questions.map((q, i) => <li key={i} className="mb-2">{q}</li>)}
          </ol>
        </Card>
      </div>

      {obs.lensCard && (
        <Card tint="sage">
          <SectionTitle>Current lens card</SectionTitle>
          <pre className="whitespace-pre-wrap font-sans text-sm">{lensCardText(obs.lensCard)}</pre>
          <div className="mt-3"><CopyButton text={lensCardText(obs.lensCard)} /></div>
        </Card>
      )}

      {lens.busy && <Working message="Updating your lens card with what the teacher shared." />}
      {lens.error && <ErrorNote message={lens.error} />}
      <div className="flex flex-wrap gap-3">
        <Button disabled={!lens.canMake || lens.busy} onClick={lens.make}>
          {obs.lensCard ? "Refresh the lens card and go to notes" : "Make the lens card and go to notes"}
        </Button>
        {obs.lensCard && <Button variant="secondary" onClick={next}>Go to notes</Button>}
      </div>
    </div>
  );
}
