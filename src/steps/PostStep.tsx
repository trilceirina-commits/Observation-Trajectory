import { useState } from "react";
import type { Update } from "../App";
import type { Observation } from "../lib/storage";
import type { DraftBlock, PostDraft } from "../../shared/types";
import { indicatorLabel } from "../../shared/dese";
import { postStream } from "../lib/api";
import { writeupText } from "../lib/writeup";
import { Button, Card, CopyButton, DraftTag, ErrorNote, Field, SectionTitle, Working } from "../components/ui";

export default function PostStep({ obs, update, next }: { obs: Observation; update: Update; next: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const post = obs.post;

  async function draft() {
    if (post && !window.confirm("Drafting again replaces the current draft, including your edits to the claim, evidence, and impact. Your judgments stay. Go ahead?")) return;
    setBusy(true);
    setError("");
    try {
      const result = await postStream<PostDraft>("/api/post", {
        setup: obs.setup,
        pre: obs.pre,
        lensCard: obs.lensCard,
        preconferenceNotes: obs.preconferenceNotes,
        notes: obs.notes,
        tally: obs.tally,
        surprises: obs.surprises,
      });
      update({ post: result });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const setBlock = (i: number, patch: Partial<DraftBlock>) => {
    if (!post) return;
    update({ post: { ...post, blocks: post.blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)) } });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <h2 className="text-3xl">Write-up draft</h2>
        {post && <DraftTag />}
      </div>
      <p className="max-w-3xl text-muted">
        Claim, evidence, impact, and judgment for each focus indicator. The draft only uses what's in your notes. The judgment and the rating are yours, so that line is left for you to write.
      </p>

      {busy && <Working message="Reading your notes and drafting the write-up. This usually takes a minute or two." />}
      {error && <ErrorNote message={error} />}
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy || obs.notes.length === 0} onClick={draft}>{post ? "Draft again from my notes" : "Draft the write-up from my notes"}</Button>
        {post && <CopyButton text={writeupText(obs)} label="Copy the write-up" />}
      </div>

      {post && (
        <>
          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <div className="flex flex-col gap-6">
              {post.blocks.map((b, i) => (
                <Card key={b.indicator} tint="white" className="flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xl">{indicatorLabel(b.indicator)}</h3>
                    <DraftTag />
                  </div>
                  {b.notEnough && <p className="rounded-md bg-gold-soft p-3 text-sm">{b.notEnough}</p>}
                  <Field label="Claim">
                    <textarea rows={3} value={b.claim} onChange={e => setBlock(i, { claim: e.target.value })} />
                  </Field>
                  <Field label="Evidence" hint="One piece per line, straight from your notes.">
                    <textarea
                      rows={Math.max(3, b.evidence.length + 1)}
                      value={b.evidence.join("\n")}
                      onChange={e => setBlock(i, { evidence: e.target.value.split("\n") })}
                    />
                  </Field>
                  <Field label="Impact">
                    <textarea rows={4} value={b.impact} onChange={e => setBlock(i, { impact: e.target.value })} />
                  </Field>
                  <Field label="Judgment" hint="Where does this land against the rubric, in your words?">
                    <textarea
                      rows={3}
                      value={obs.judgments[b.indicator] ?? ""}
                      onChange={e => update({ judgments: { ...obs.judgments, [b.indicator]: e.target.value } })}
                    />
                  </Field>
                  <details className="rounded-md border border-line bg-card p-3 text-sm">
                    <summary className="cursor-pointer font-semibold">Evidence in your notes for each level</summary>
                    <p className="mt-2 text-xs text-muted">This lays out evidence only. It isn't a rating.</p>
                    <dl className="mt-2 flex flex-col gap-2">
                      {b.levelEvidence.map(l => (
                        <div key={l.level}>
                          <dt className="font-semibold">{l.level}</dt>
                          <dd className="text-muted">{l.evidence}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                </Card>
              ))}
            </div>

            <aside className="flex flex-col gap-4 lg:sticky lg:top-4 lg:self-start">
              <Card tint="gold">
                <SectionTitle sub="Worth a second look before this goes anywhere.">Check your evidence</SectionTitle>
                <FlagList title="Thin evidence" items={post.flags.thinEvidence} />
                <div className="mt-3">
                  <p className="text-sm font-semibold">Notes that state a conclusion</p>
                  {post.flags.highInference.length === 0 ? (
                    <p className="text-sm text-muted">None found.</p>
                  ) : (
                    <ul className="mt-1 flex flex-col gap-2 text-sm">
                      {post.flags.highInference.map((h, i) => (
                        <li key={i}>
                          <p className="italic">"{h.note}"</p>
                          <p className="text-muted">{h.question}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="mt-3"><FlagList title="Norms check" items={post.flags.normsCheck} /></div>
                {post.flags.redirectPattern && (
                  <div className="mt-3">
                    <p className="text-sm font-semibold">Redirect pattern</p>
                    <p className="text-sm">{post.flags.redirectPattern}</p>
                  </div>
                )}
              </Card>
              {post.participationPattern && (
                <Card tint="white">
                  <SectionTitle>Participation pattern</SectionTitle>
                  <p className="text-sm">{post.participationPattern}</p>
                </Card>
              )}
            </aside>
          </div>
          <div className="flex flex-wrap gap-3">
            <CopyButton text={writeupText(obs)} label="Copy the write-up" />
            <Button onClick={next}>Next: post-conference plan</Button>
          </div>
        </>
      )}
    </div>
  );
}

function FlagList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="text-sm font-semibold">{title}</p>
      {items.length === 0 ? (
        <p className="text-sm text-muted">None found.</p>
      ) : (
        <ul className="mt-1 list-disc pl-5 text-sm">
          {items.map((t, i) => <li key={i}>{t}</li>)}
        </ul>
      )}
    </div>
  );
}
