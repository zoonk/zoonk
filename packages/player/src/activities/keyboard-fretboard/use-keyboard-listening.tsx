"use client";

import {
  type NoteTarget,
  targetSpelling,
} from "@zoonk/core/library/activities/templates/_utils/music";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useListeningOption } from "../../components/use-listening-option";
import { useNoteNames } from "../_utils/use-music-labels";
import { type ActivityPhase } from "../activity-renderer";

export function useKeyboardListening({
  byEar,
  onPlay,
  phase,
  target,
  unavailable,
}: {
  byEar?: boolean;
  onPlay: () => void;
  phase: ActivityPhase;
  target: NoteTarget;
  unavailable: boolean;
}) {
  const asksByEar = Boolean(byEar) && phase !== "explore";
  const isHeld = phase === "checked";
  const cantListen = useListeningOption({ asksByEar: asksByEar && !isHeld, unavailable });
  const readsSound = cantListen || unavailable;

  return {
    earControls: asksByEar ? { onPlay: cantListen ? null : onPlay } : null,
    soundAsText: asksByEar && readsSound && (
      <SoundAsText isHeld={isHeld} notes={targetSpelling(target)} />
    ),
  };
}

/** The notes a by-ear sound plays, as text for a learner who can't listen, and at once when the sound can't load. */
function SoundAsText({ isHeld, notes }: { isHeld: boolean; notes: readonly string[] }) {
  const t = useExtracted();
  const { display, spoken } = useNoteNames();

  return (
    <p aria-live="polite" className={cn("text-sm", isHeld && "invisible")}>
      <span aria-hidden="true">
        {t("The sound plays: {notes}", { notes: notes.map((note) => display(note)).join(", ") })}
      </span>
      <span className="sr-only">
        {t("The sound plays: {notes}", { notes: notes.map((note) => spoken(note)).join(", ") })}
      </span>
    </p>
  );
}
