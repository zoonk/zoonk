"use client";

import { MAX_ANSWER_ITEMS } from "@zoonk/core/library/activities/answer-limits";
import { isKeyboardMelody } from "@zoonk/core/library/activities/templates/_utils/music";
import { Button } from "@zoonk/ui/components/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundNote } from "../_components/activity-sound-button";
import { FRETBOARD_SPAN, GuitarFretboard } from "../_components/guitar-fretboard";
import { GUITAR_TUNING, type GuitarVoicing, stringNoteMidi } from "../_utils/guitar-voicing";
import { midiToNote, noteToMidi } from "../_utils/music-notes";
import { together } from "../_utils/sound-events";
import { useFretboardLabels } from "../_utils/use-fretboard-labels";
import { useInstrument } from "../_utils/use-instrument";
import { useNoteNames } from "../_utils/use-music-labels";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { KeyboardFretboardHeader } from "./keyboard-fretboard-header";
import {
  KEYBOARD_FROM,
  expectedPitches,
  fretWindowStart,
  initialPitches,
  keyboardHeading,
  melodySound,
  pitchSpelling,
  samePitches,
  targetPitches,
  targetSound,
  voicingFor,
  voicingMidis,
  voicingPitches,
} from "./keyboard-fretboard-notes";
import { useKeyboardListening } from "./use-keyboard-listening";

const melodySchema = z.array(z.int()).max(MAX_ANSWER_ITEMS);
const voicingSchema = z.array(z.number().nullable());
const firstFretSchema = z.int().nonnegative();

const OCTAVE = 12;
const STRUM_GAP = 0.04;
const HIGHEST_WINDOW = 12;
const NO_STRINGS: GuitarVoicing = GUITAR_TUNING.map(() => null);

function withFret(voicing: GuitarVoicing, stringIndex: number, fret: number | null) {
  return voicing.map((current, index) => (index === stringIndex ? fret : current));
}

function lastFret(midis: readonly number[]): GuitarVoicing {
  const last = midis.at(-1);

  return last === undefined
    ? NO_STRINGS
    : (voicingFor([last % OCTAVE], midiToNote(last)) ?? NO_STRINGS);
}

export function GuitarOnlyBoard(props: ActivityRendererProps<"keyboardFretboard">) {
  const { answer, content, expected, labelId, onAnswerChange, phase, preview } = props;
  const t = useExtracted();
  const { display, spoken } = useNoteNames();
  const labels = useFretboardLabels();
  const guitar = useInstrument("guitar");
  const { check, fields } = content;
  const isChecked = phase === "checked";
  const spell = pitchSpelling([fields.target, fields.start]);

  const isMelody = isKeyboardMelody(fields);

  const initial = preview ? targetPitches(fields.start) : initialPitches(props);
  const source = phase === "explore" ? fields.target : (fields.start ?? fields.target);
  const written = source.kind === "notes" && initial.length > 0 ? source.notes : [];
  const notes = answer?.kind === "notes" ? answer.notes : written;

  const [melody, setMelody] = usePracticeState("melody", melodySchema, () =>
    notes.length > 0
      ? notes.map((note) => noteToMidi(note) ?? KEYBOARD_FROM)
      : initial.map((pitch) => KEYBOARD_FROM + pitch),
  );

  const [voicing, setVoicing] = usePracticeState<GuitarVoicing>("voicing", voicingSchema, () =>
    isMelody && answer?.kind === "notes"
      ? lastFret(melody)
      : (voicingFor(initial, notes[0]) ?? (isMelody ? lastFret(melody) : NO_STRINGS)),
  );

  const [firstFret, setFirstFret] = usePracticeState("firstFret", firstFretSchema, () =>
    fretWindowStart(voicing, FRETBOARD_SPAN),
  );

  const played = isMelody ? melody.map((midi) => midi % OCTAVE) : voicingPitches(voicing);
  const expectedSet = expectedPitches(expected, targetPitches(fields.target));
  const showAnswer = isChecked && (check.kind === "interaction" || Boolean(fields.byEar));

  function updateMelody(next: number[]) {
    guitar.stop();
    setMelody(next);

    if (check.kind === "interaction") {
      onAnswerChange(
        next.length > 0 ? { kind: "notes", notes: next.map((midi) => midiToNote(midi)) } : null,
      );
    }
  }

  function handleChange(stringIndex: number, fret: number | null) {
    if (isMelody) {
      if (fret === null || melody.length >= MAX_ANSWER_ITEMS) {
        return;
      }

      const midi = stringNoteMidi(stringIndex, fret);
      setVoicing(withFret(NO_STRINGS, stringIndex, fret));
      updateMelody([...melody, midi]);
      void guitar.play(together([midi]));
      return;
    }

    const next = withFret(voicing, stringIndex, fret);
    const midis = voicingMidis(next);
    setVoicing(next);

    if (fret !== null) {
      void guitar.play(together([stringNoteMidi(stringIndex, fret)]));
    }

    if (check.kind === "interaction") {
      onAnswerChange(
        midis.length > 0 ? { kind: "notes", notes: midis.map((midi) => midiToNote(midi)) } : null,
      );
    }
  }

  function markOf(stringIndex: number) {
    const fret = voicing[stringIndex];

    const pitch =
      fret === null || fret === undefined ? null : stringNoteMidi(stringIndex, fret) % OCTAVE;

    if (isMelody || !showAnswer || check.kind !== "interaction" || pitch === null) {
      return "new" as const;
    }

    return expectedSet.includes(pitch) ? ("correct" as const) : ("wrong" as const);
  }

  function playTarget() {
    guitar.stop();
    void guitar.play(targetSound(fields.target, fields.byEar));
  }

  function hearNotes() {
    if (!isMelody) {
      void guitar.play(together(voicingMidis(voicing), { gap: STRUM_GAP }));
      return;
    }

    if (phase === "explore" && samePitches(played, expectedSet)) {
      playTarget();
      return;
    }

    guitar.stop();
    void guitar.play(melodySound(melody));
  }

  const listening = useKeyboardListening({
    byEar: preview ? undefined : fields.byEar,
    onPlay: playTarget,
    phase,
    target: fields.target,
    unavailable: guitar.status === "unavailable",
  });

  return (
    <>
      <ActivityCanvas labelId={labelId}>
        {!preview && (
          <KeyboardFretboardHeader
            byEar={listening.earControls}
            checked={isChecked}
            interaction={check.kind === "interaction"}
            isMelody={isMelody}
            heading={keyboardHeading({ content, phase, shown: played })}
            notes={played.map((pitch) => spell(pitch))}
            onHear={hearNotes}
            onUndo={() => {
              const next = melody.slice(0, -1);
              const previous = lastFret(next);
              setVoicing(previous);
              setFirstFret(fretWindowStart(previous, FRETBOARD_SPAN));
              updateMelody(next);
            }}
            start={fields.start}
            target={fields.target}
          />
        )}

        <GuitarFretboard
          {...labels}
          disabled={isChecked}
          firstFret={firstFret}
          label={t("Guitar strings")}
          isMelody={isMelody}
          markOf={markOf}
          nameOf={(midi) => display(spell(midi))}
          onChange={handleChange}
          voicing={voicing}
        />

        {listening.soundAsText}

        <FretWindow firstFret={firstFret} isChecked={isChecked} setFirstFret={setFirstFret} />

        {listening.instruction}
        <ActivitySoundNote status={guitar.status} />

        <ActivityTextAlternative>
          {t("A guitar neck. Playing: {notes}.", {
            notes:
              played.length > 0
                ? played.map((pitch) => spoken(spell(pitch))).join(", ")
                : t("none"),
          })}
        </ActivityTextAlternative>
      </ActivityCanvas>

      {listening.wayOut}
    </>
  );
}

function FretWindow({
  firstFret,
  isChecked,
  setFirstFret,
}: {
  firstFret: number;
  isChecked: boolean;
  setFirstFret: (fret: number) => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex items-center justify-between gap-2">
      <Button
        aria-label={t("Lower frets")}
        disabled={isChecked || firstFret <= 1}
        onClick={() => setFirstFret(firstFret - 1)}
        size="icon"
        type="button"
        variant="outline"
      >
        <ChevronLeft aria-hidden="true" />
      </Button>

      <p aria-live="polite" className="text-muted-foreground text-sm tabular-nums">
        {t("Frets {from} to {to}", {
          from: String(firstFret),
          to: String(firstFret + FRETBOARD_SPAN - 1),
        })}
      </p>

      <Button
        aria-label={t("Higher frets")}
        disabled={isChecked || firstFret >= HIGHEST_WINDOW}
        onClick={() => setFirstFret(firstFret + 1)}
        size="icon"
        type="button"
        variant="outline"
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}
