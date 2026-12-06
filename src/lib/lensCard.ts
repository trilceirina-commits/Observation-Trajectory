import { useState } from "react";
import type { Observation } from "./storage";
import type { LensCard } from "../../shared/types";
import { postStream } from "./api";

export const MAX_PINNED = 5;

/** Turn the picked look-fors (plus any pre-conference notes) into the lens card. */
export function useLensCard(obs: Observation, onDone: (card: LensCard) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = (obs.pre?.lookFors ?? []).filter(l => obs.selectedLookForIds.includes(l.id));
  async function make() {
    setBusy(true);
    setError("");
    try {
      const card = await postStream<LensCard>("/api/lens-card", {
        setup: obs.setup,
        selected,
        preconferenceNotes: obs.preconferenceNotes,
      });
      onDone(card);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }
  return { make, busy, error, canMake: selected.length > 0 && selected.length <= MAX_PINNED };
}

export function lensCardText(card: LensCard): string {
  return [
    card.feedbackFocus ? `Teacher wants feedback on: ${card.feedbackFocus}` : "",
    ...card.lookFors.map((l, i) => `${i + 1}. ${l.text} (${l.indicator})`),
    card.reminder,
  ].filter(Boolean).join("\n");
}
