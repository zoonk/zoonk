"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { CantListenSwitch } from "../../components/cant-listen-switch";
import { CANT_LISTEN_TODAY, useTodayChoice } from "../../lesson/use-today-choice";
import { useNoteNames } from "../_utils/use-music-labels";
import { type ActivityPhase } from "../activity-renderer";
import { type NoteTarget, targetSpelling } from "./keyboard-fretboard-notes";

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
  const [cantListen, setCantListen] = useTodayChoice(CANT_LISTEN_TODAY);
  const asksByEar = Boolean(byEar) && phase !== "explore";
  const isHeld = phase === "checked";
  const readsSound = cantListen || unavailable;

  return {
    earControls: asksByEar ? { onPlay: cantListen ? null : onPlay } : null,
    instruction: asksByEar && !readsSound && <PlayThenPick isHeld={isHeld} />,
    soundAsText: asksByEar && readsSound && (
      <SoundAsText isHeld={isHeld} notes={targetSpelling(target)} />
    ),
    wayOut: asksByEar && (cantListen || !unavailable) && (
      <CantListenSwitch cantListen={cantListen} disabled={isHeld} onChange={setCantListen} />
    ),
  };
}

/** What helps a learner answer by ear leaves at the check and keeps its room. */
function PlayThenPick({ isHeld }: { isHeld: boolean }) {
  const t = useExtracted();

  return (
    <p className={cn("text-muted-foreground text-sm", isHeld && "invisible")}>
      {t("Play the sound, then pick.")}
    </p>
  );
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
