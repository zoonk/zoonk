"use client";

import { pitchClass } from "@zoonk/core/library/activities/templates/_utils/music";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { Undo2 } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { ActivitySoundButton } from "../_components/activity-sound-button";
import { useChordName, useNoteNames } from "../_utils/use-music-labels";
import {
  type KeyboardHeading,
  type NoteTarget,
  changesOneHalfStep,
} from "./keyboard-fretboard-notes";

type ByEar = { onPlay: (() => void) | null };

function useTargetName() {
  const t = useExtracted();
  const chordName = useChordName();

  return (shown: NoteTarget) =>
    shown.kind === "chord"
      ? chordName(shown.root, shown.quality)
      : t("{count, plural, one {# note} other {# notes}}", { count: shown.notes.length });
}

/** A sound picked by ear gets its name at the check, in room held for it from the start. */
function KeyboardSoundName({ isChecked, target }: { isChecked: boolean; target: NoteTarget }) {
  const nameOf = useTargetName();

  return (
    <p
      className={cn(
        "min-w-32 flex-1 basis-0 text-lg leading-tight font-semibold",
        !isChecked && "invisible",
      )}
    >
      {nameOf(target)}
    </p>
  );
}

/**
 * Where a by-ear choice puts the sound's name: beside the play button, or over the notes
 * shown as text where they stand in for the sound.
 */
export function keyboardSoundName({
  isChecked,
  isShown,
  soundAsText,
  target,
}: {
  isChecked: boolean;
  isShown: boolean;
  soundAsText: React.ReactNode;
  target: NoteTarget;
}) {
  if (!isShown) {
    return { below: null, beside: null };
  }

  const name = <KeyboardSoundName isChecked={isChecked} target={target} />;

  if (!soundAsText) {
    return { below: null, beside: name };
  }

  return {
    below: (
      <div className="grid items-center *:col-start-1 *:row-start-1">
        {soundAsText}
        {name}
      </div>
    ),
    beside: null,
  };
}

export function KeyboardHalfStepHint({
  start,
  target,
}: {
  start: readonly number[];
  target: readonly number[];
}) {
  const t = useExtracted();

  return changesOneHalfStep(start, target) ? (
    <p className="text-muted-foreground text-sm">
      {t("A half step is the distance to the next key, counting black keys.")}
    </p>
  ) : null;
}

export function KeyboardFretboardHeader({
  byEar,
  checked,
  heading,
  interaction,
  isMelody,
  notes,
  onHear,
  onUndo,
  soundName,
  start,
  target,
}: {
  byEar: ByEar | null;
  checked: boolean;
  heading: KeyboardHeading;
  interaction: boolean;
  isMelody: boolean;
  notes: readonly string[];
  onHear?: () => void;
  onUndo: () => void;
  soundName?: React.ReactNode;
  start?: NoteTarget;
  target: NoteTarget;
}) {
  const t = useExtracted();
  const nameOf = useTargetName();
  const { display, spoken } = useNoteNames();

  const correction =
    checked && interaction && isMelody && target.kind === "notes" ? target.notes : null;

  function playedNote(note: string, index: number) {
    const wrong = correction && pitchClass(note) !== pitchClass(correction[index] ?? "");

    return (
      <Fragment key={index}>
        {index > 0 && ", "}
        {wrong ? (
          <span className="text-destructive-text underline underline-offset-2">
            {display(note)}
          </span>
        ) : (
          display(note)
        )}
      </Fragment>
    );
  }

  function title() {
    if (heading === "byEar" || heading === "yours") {
      return t("Your notes");
    }

    return nameOf(heading === "start" && start ? start : target);
  }

  return (
    <div className="flex flex-col gap-3">
      {onHear && (
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-lg leading-tight font-semibold">{title()}</p>

          <p aria-live="polite" className="text-muted-foreground text-sm">
            <span aria-hidden="true">
              {notes.length > 0
                ? notes.map((note, index) => playedNote(note, index))
                : t("No notes yet")}
            </span>
            <span className="sr-only">
              {notes.length > 0
                ? t("On the keys: {notes}", { notes: notes.map((note) => spoken(note)).join(", ") })
                : t("No notes yet")}
            </span>
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {byEar?.onPlay && (
          <ActivitySoundButton className="justify-start" onPlay={byEar.onPlay}>
            {t("Play the sound")}
          </ActivitySoundButton>
        )}

        {soundName}

        {onHear && (
          <ActivitySoundButton
            className="justify-start"
            disabled={notes.length === 0 || (byEar !== null && checked && !isMelody)}
            onPlay={onHear}
          >
            {byEar ? t("Hear your notes") : t("Play the sound")}
          </ActivitySoundButton>
        )}

        {onHear && isMelody && (
          <Button
            aria-label={t("Undo")}
            className={cn(checked && "invisible")}
            disabled={notes.length === 0 || checked}
            onClick={onUndo}
            size="icon-lg"
            type="button"
            variant="outline"
          >
            <Undo2 aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}
