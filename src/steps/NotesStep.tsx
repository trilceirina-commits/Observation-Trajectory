import { useEffect, useRef, useState } from "react";
import type { Update } from "../App";
import { newId, type Observation } from "../lib/storage";
import type { NoteLine, TallyRow } from "../../shared/types";
import { Button, Card, Field, SectionTitle } from "../components/ui";

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "--:--" : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** A label that looks like a whole name gets a gentle reminder. */
export function looksLikeName(label: string): boolean {
  return /^[A-Za-z][a-z]{3,}$/.test(label.trim()) || /^[A-Za-z]+\s+[A-Za-z]{2,}/.test(label.trim());
}

export default function NotesStep({ obs, update, next }: { obs: Observation; update: Update; next: () => void }) {
  const card = obs.lensCard;
  const [draft, setDraft] = useState("");
  const [pendingTags, setPendingTags] = useState<string[]>([]);
  const [cardOpen, setCardOpen] = useState(true);
  const listEnd = useRef<HTMLDivElement>(null);

  const setNotes = (notes: NoteLine[]) => update({ notes });
  const setTally = (tally: TallyRow[]) => update({ tally });

  function addLine() {
    const text = draft.trim();
    if (!text) return;
    setNotes([...obs.notes, { id: newId(), time: new Date().toISOString(), text, tags: pendingTags }]);
    setDraft("");
    setPendingTags([]);
  }

  useEffect(() => {
    listEnd.current?.scrollIntoView({ block: "nearest" });
  }, [obs.notes.length]);

  const cardItems = card?.lookFors ?? [];

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-3xl">Observation notes</h2>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          <Card tint="white" className="flex flex-col gap-3">
            <SectionTitle sub="Press Enter to save a line with the time. Shift+Enter for a new line inside a note. Quote the teacher and students when you can, and use initials or seat numbers only.">Notes</SectionTitle>
            <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto pr-1">
              {obs.notes.length === 0 && <p className="text-sm text-muted">Your timestamped notes will show up here.</p>}
              {obs.notes.map(n => (
                <div key={n.id} className="flex items-start gap-3 rounded-md border border-line px-3 py-2">
                  <span className="mt-2 w-16 shrink-0 text-xs font-semibold text-muted">{formatTime(n.time)}</span>
                  <div className="flex flex-1 flex-col gap-1.5">
                    <textarea
                      rows={Math.min(4, Math.max(1, Math.ceil(n.text.length / 80)))}
                      className="w-full border-transparent px-1 py-1 hover:border-line"
                      value={n.text}
                      onChange={e => setNotes(obs.notes.map(x => (x.id === n.id ? { ...x, text: e.target.value } : x)))}
                    />
                    {cardItems.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {cardItems.map((l, i) => {
                          const on = n.tags.includes(l.id);
                          return (
                            <button
                              key={l.id}
                              type="button"
                              title={l.text}
                              onClick={() => setNotes(obs.notes.map(x => (x.id === n.id ? { ...x, tags: on ? x.tags.filter(t => t !== l.id) : [...x.tags, l.id] } : x)))}
                              className={`rounded-full border px-2 py-0.5 text-xs ${on ? "border-sage bg-sage text-white" : "border-line text-muted hover:border-sage"}`}
                            >
                              {i + 1}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <button type="button" className="text-xs text-muted hover:text-terra" onClick={() => setNotes(obs.notes.filter(x => x.id !== n.id))}>Remove</button>
                </div>
              ))}
              <div ref={listEnd} />
            </div>
            <textarea
              rows={3}
              aria-label="New note"
              placeholder="What do you see and hear?"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  addLine();
                }
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              {cardItems.length > 0 && <span className="text-xs text-muted">Tag this line:</span>}
              {cardItems.map((l, i) => {
                const on = pendingTags.includes(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    title={l.text}
                    onClick={() => setPendingTags(on ? pendingTags.filter(t => t !== l.id) : [...pendingTags, l.id])}
                    className={`rounded-full border px-3 py-1 text-xs ${on ? "border-sage bg-sage text-white" : "border-line hover:border-sage"}`}
                  >
                    {i + 1}. {l.text.length > 38 ? `${l.text.slice(0, 38)}...` : l.text}
                  </button>
                );
              })}
              <Button className="ml-auto" disabled={!draft.trim()} onClick={addLine}>Save line</Button>
            </div>
            <p className="text-xs text-muted">Write what you see and hear, not what it means yet. Notes save in this browser as you go.</p>
          </Card>

          <Tally rows={obs.tally} setRows={setTally} />

          <Card tint="white">
            <Field label="What surprised me" hint="Anything the plan didn't predict. It counts as much as what the plan did.">
              <textarea rows={4} value={obs.surprises} onChange={e => update({ surprises: e.target.value })} />
            </Field>
          </Card>

          <div>
            <Button disabled={obs.notes.length === 0} onClick={next}>I'm done observing, go to the write-up</Button>
          </div>
        </div>

        <aside className="lg:sticky lg:top-4 lg:self-start">
          <Card tint="sage">
            <div className="flex items-center justify-between">
              <h3 className="text-xl">Lens card</h3>
              <button type="button" className="text-sm text-sage underline" onClick={() => setCardOpen(!cardOpen)}>{cardOpen ? "Hide" : "Show"}</button>
            </div>
            {cardOpen && (
              card ? (
                <div className="mt-3 flex flex-col gap-3 text-sm">
                  {card.feedbackFocus && <p><span className="font-semibold">Teacher wants feedback on: </span>{card.feedbackFocus}</p>}
                  <ol className="flex flex-col gap-2">
                    {card.lookFors.map((l, i) => (
                      <li key={l.id} className="flex gap-2">
                        <span className="font-semibold text-sage">{i + 1}</span>
                        <span>{l.text} <span className="text-xs text-muted">({l.indicator})</span></span>
                      </li>
                    ))}
                  </ol>
                  <p className="border-t border-sage/20 pt-2 italic text-muted">{card.reminder}</p>
                  {obs.notes.length > 0 && (
                    <p className="text-xs text-muted">
                      Tagged so far: {card.lookFors.map((l, i) => `${i + 1}: ${obs.notes.filter(n => n.tags.includes(l.id)).length}`).join(" · ")}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">No lens card yet. You can still take notes, or go back and make one.</p>
              )
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Tally({ rows, setRows }: { rows: TallyRow[]; setRows: (rows: TallyRow[]) => void }) {
  const [label, setLabel] = useState("");
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");

  const bump = (id: string, key: "calledOn" | "talk" | "redirected", delta: number) => {
    setRows(rows.map(r => (r.id === id ? { ...r, [key]: Math.max(0, r[key] + delta) } : r)));
    if (key === "redirected" && delta > 0) { setNoteFor(id); setNoteText(""); }
  };
  const add = () => {
    const l = label.trim();
    if (!l) return;
    setRows([...rows, { id: newId(), label: l, calledOn: 0, talk: 0, redirected: 0, redirectNotes: [] }]);
    setLabel("");
  };
  const saveNote = () => {
    if (!noteFor) return;
    if (noteText.trim()) {
      const stamp = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      setRows(rows.map(r => (r.id === noteFor ? { ...r, redirectNotes: [...r.redirectNotes, `[${stamp}] ${noteText.trim()}`] } : r)));
    }
    setNoteFor(null);
    setNoteText("");
  };

  return (
    <Card tint="white" className="flex flex-col gap-3">
      <SectionTitle sub="Initials or seat numbers only. When you add a redirect, jot what happened just before it and how it was handled.">Participation tally</SectionTitle>
      <div className="flex gap-2">
        <input
          aria-label="Student initials or seat number"
          placeholder="Initials or seat #"
          className="w-48"
          value={label}
          onChange={e => setLabel(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
        />
        <Button variant="secondary" disabled={!label.trim()} onClick={add}>Add</Button>
      </div>
      {label && looksLikeName(label) && <p className="text-sm text-terra">That looks like a name. Please use initials or a seat number instead.</p>}
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 pr-3 font-semibold">Student</th>
                <th className="py-1 pr-3 font-semibold">Called on</th>
                <th className="py-1 pr-3 font-semibold">Partner or group talk</th>
                <th className="py-1 pr-3 font-semibold">Redirected</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} className="border-t border-line align-top">
                  <td className="py-2 pr-3 font-semibold">
                    {r.label}
                    {looksLikeName(r.label) && <span className="block text-xs font-normal text-terra">Use initials</span>}
                  </td>
                  {(["calledOn", "talk", "redirected"] as const).map(key => (
                    <td key={key} className="py-2 pr-3">
                      <div className="flex items-center gap-1">
                        <button type="button" aria-label={`Minus ${key}`} className="h-7 w-7 rounded border border-line" onClick={() => bump(r.id, key, -1)}>-</button>
                        <span className="w-6 text-center tabular-nums">{r[key]}</span>
                        <button type="button" aria-label={`Add ${key} for ${r.label}`} className="h-7 w-7 rounded border border-sage text-sage" onClick={() => bump(r.id, key, 1)}>+</button>
                      </div>
                      {key === "redirected" && r.redirectNotes.length > 0 && (
                        <ul className="mt-1 text-xs text-muted">
                          {r.redirectNotes.map((n, i) => <li key={i}>{n}</li>)}
                        </ul>
                      )}
                    </td>
                  ))}
                  <td className="py-2">
                    <button type="button" className="text-xs text-muted hover:text-terra" onClick={() => setRows(rows.filter(x => x.id !== r.id))}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {noteFor && (
        <div className="flex flex-col gap-2 rounded-md border border-gold/40 bg-gold-soft p-3">
          <label className="text-sm">What happened just before, and how was it handled? (optional)</label>
          <div className="flex gap-2">
            <input
              autoFocus
              className="flex-1"
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); saveNote(); } }}
            />
            <Button variant="secondary" onClick={saveNote}>{noteText.trim() ? "Save" : "Skip"}</Button>
          </div>
        </div>
      )}
    </Card>
  );
}
