"use client";

import {
  chordPitchClasses,
  noteToMidi,
} from "@zoonk/core/library/activities/templates/_utils/music";
import { FRETBOARD_SPAN, GuitarFretboard } from "../../activities/_components/guitar-fretboard";
import { PianoKeyboard } from "../../activities/_components/piano-keyboard";
import {
  GUITAR_TUNING,
  type GuitarVoicing,
  findGuitarVoicing,
} from "../../activities/_utils/guitar-voicing";
import { chordMidis } from "../../activities/_utils/music-notes";
import { useFretboardLabels } from "../../activities/_utils/use-fretboard-labels";
import { type TestInstrument, type TestItem } from "./test-instruments";
import { useNames } from "./use-names";

const OCTAVE = 12;
const NOTHING_PRESSED: GuitarVoicing = GUITAR_TUNING.map(() => null);

function noteVoicing(midi: number): GuitarVoicing {
  const string = GUITAR_TUNING.findLastIndex((open) => open <= midi);
  return NOTHING_PRESSED.with(string, midi - (GUITAR_TUNING[string] ?? 0));
}

function itemVoicing(item: TestItem): GuitarVoicing {
  if (item.target.kind === "note") {
    return noteVoicing(item.target.midi);
  }

  const { chord } = item;
  const bass = chord ? (noteToMidi(chord.root) ?? 0) % OCTAVE : 0;
  const pitchClasses = chord ? (chordPitchClasses(chord.root, chord.quality) ?? []) : [];
  return findGuitarVoicing({ bass, pitchClasses }) ?? NOTHING_PRESSED;
}

function Neck({ item }: { item: TestItem }) {
  const { itemName, noteName } = useNames();
  const labels = useFretboardLabels();
  const voicing = itemVoicing(item);
  const highest = Math.max(0, ...voicing.map((fret) => fret ?? 0));
  const firstFret = highest > FRETBOARD_SPAN ? highest - FRETBOARD_SPAN + 1 : 1;

  return (
    <GuitarFretboard
      firstFret={firstFret}
      label={itemName(item)}
      nameOf={(midi) => noteName(midi).replace(/\d+$/u, "")}
      voicing={voicing}
      {...labels}
    />
  );
}

function Keys({ item }: { item: TestItem }) {
  const { itemName, noteName } = useNames();
  const { chord, target } = item;
  const midis = chord ? chordMidis(chord.root, chord.quality) : [];
  const shown = target.kind === "note" ? [target.midi] : midis;

  const lowest = Math.floor(Math.min(...shown) / OCTAVE) * OCTAVE;
  const fits = Math.max(...shown) <= lowest + OCTAVE;

  return (
    <PianoKeyboard
      from={lowest}
      label={itemName(item)}
      marks={new Map(shown.map((midi) => [midi, "new"]))}
      nameOf={(midi) => noteName(midi).replace(/\d+$/u, "")}
      spokenNameOf={noteName}
      to={lowest + OCTAVE * (fits ? 1 : 2)}
    />
  );
}

export function ItemDrawing({
  drawing,
  item,
}: {
  drawing: TestInstrument["drawing"];
  item: TestItem;
}) {
  if (drawing === "guitar") {
    return <Neck item={item} />;
  }

  return drawing === "piano" ? <Keys item={item} /> : null;
}
