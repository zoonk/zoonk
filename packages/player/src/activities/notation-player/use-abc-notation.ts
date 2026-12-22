"use client";

import {
  pitchClassName,
  spellOnLetter,
} from "@zoonk/core/library/activities/templates/_utils/music";
import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import {
  type NoteTimingEvent,
  type TimingCallbacks,
  type TuneObject,
  type parseOnly,
  type renderAbc,
} from "abcjs";
import { useLayoutEffect, useRef, useState } from "react";
import { type SoundEvent } from "../_utils/sound-events";
import { notationEngine } from "./notation-engine";
import { notationToDraw } from "./notation-text";

type Abcjs = {
  parseOnly: typeof parseOnly;
  TimingCallbacks: typeof TimingCallbacks;
  renderAbc: typeof renderAbc;
};

export type NotationView = "staff" | "tab";

const SECONDS_PER_MINUTE = 60;
const STAFF_MARGIN = 12;
const WIDE_STAFF = 480;
const BARS_PER_NARROW_LINE = 2;
const BARS_PER_WIDE_LINE = 4;
const MIN_SPACING = 1.8;
const MAX_SPACING = 2.7;
const MS = 1000;

export function tuneSound({
  bpm,
  beatLength,
  events,
}: {
  beatLength: number;
  bpm: number;
  events: readonly NoteTimingEvent[];
}): SoundEvent[] {
  const secondsPerWhole = SECONDS_PER_MINUTE / bpm / beatLength;

  return events.flatMap((event) =>
    (event.midiPitches ?? []).map((pitch) => ({
      at: event.milliseconds / MS,
      duration: pitch.duration * secondsPerWhole,
      midi: pitch.pitch,
    })),
  );
}

type TuneOutline = string[][];

/**
 * abcjs drops the guitar tab when it wraps lines itself (https://github.com/paulrosen/abcjs/issues/1195),
 * so the tab view breaks its lines at fixed measures instead: abcjs reads one list per section of
 * the tune, each the last measure of every line.
 */
function lineLayout({
  abcjs,
  barsPerLine,
  music,
  view,
}: {
  abcjs: Abcjs;
  barsPerLine: number;
  music: string;
  view: NotationView;
}) {
  if (view === "tab") {
    // A break at the final bar draws an empty staff with just its clef.
    const [tune] = abcjs.parseOnly(music);

    const breaks = tune
      .deline()
      .filter((line) => line.staff)
      .map((line) => {
        const voice = line.staff?.[0]?.voices?.[0] ?? [];
        const lastNote = voice.findLastIndex((item) => item.el_type === "note");
        const bars = voice.filter((item, index) => item.el_type === "bar" && index < lastNote);

        return Array.from(
          { length: Math.floor(bars.length / barsPerLine) },
          (_, index) => (index + 1) * barsPerLine - 1,
        );
      });

    return {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- abcjs's types declare a flat list, but its parser reads one list per section (https://github.com/paulrosen/abcjs/issues/1196).
      lineBreaks: breaks as unknown as number[],
      tablature: [{ instrument: "guitar" as const, label: " " }],
    };
  }

  return {
    wrap: {
      maxSpacing: MAX_SPACING,
      minSpacing: MIN_SPACING,
      preferredMeasuresPerLine: barsPerLine,
    },
  };
}

/**
 * Names an event's notes as the staff writes them. abcjs times notes by pitch alone and marks each
 * by where it starts in the text, so both are paired from low to high.
 */
function staffNames(tune: TuneObject) {
  const written = new Map(
    tune
      .deline()
      .flatMap((line) => line.staff ?? [])
      .flatMap((staff) => staff.voices ?? [])
      .flat()
      .flatMap((item) =>
        item.el_type === "note"
          ? [[item.startChar, (item.pitches ?? []).map((note) => note.pitch)] as const]
          : [],
      ),
  );

  return ({ midiPitches = [], startCharArray = [] }: NoteTimingEvent): string[] => {
    const midis = midiPitches.map((note) => note.pitch).toSorted((a, b) => a - b);

    const letters = startCharArray
      .flatMap((start) => written.get(start) ?? [])
      .toSorted((a, b) => a - b);

    return midis.map((midi, index) => {
      const letter = letters.length === midis.length ? letters[index] : undefined;
      return letter === undefined ? pitchClassName(midi) : spellOnLetter(midi, letter);
    });
  };
}

function outlineTune(abcjs: Abcjs, tune: TuneObject): TuneOutline {
  const events = new abcjs.TimingCallbacks(tune, {}).noteTimings.filter(
    (event) => event.type === "event" && (event.midiPitches?.length ?? 0) > 0,
  );

  const bars = Math.max(0, ...events.map((event) => event.measureNumber ?? 0)) + 1;
  const outline: TuneOutline = Array.from({ length: bars }, () => []);
  const namesOf = staffNames(tune);
  const left = new Set<number>();
  let playing: number | null = null;

  // Timings follow playback, so a repeat plays its bars again; each written bar keeps its first pass.
  for (const event of events) {
    const bar = event.measureNumber ?? 0;

    if (bar !== playing && playing !== null) {
      left.add(playing);
    }

    playing = bar;

    if (!left.has(bar)) {
      outline[bar]?.push(...namesOf(event));
    }
  }

  return outline;
}

export function useAbcNotation({
  label,
  notation,
  view,
}: {
  label: string;
  notation: string;
  view: NotationView;
}) {
  const { ref: canvasRef, width } = useMeasuredWidth<HTMLElement>(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const [loaded, setLoaded] = useState<{ outline: TuneOutline; tune: TuneObject } | null>(null);

  const abcjs = notationEngine.useModule({ wait: true });

  useLayoutEffect(() => {
    const container = containerRef.current;

    if (!container || !abcjs || width === 0) {
      return;
    }

    const barsPerLine = width < WIDE_STAFF ? BARS_PER_NARROW_LINE : BARS_PER_WIDE_LINE;

    const music = notationToDraw(notation);

    const [tune] = abcjs.renderAbc(container, music, {
      add_classes: true,
      ariaLabel: label,
      foregroundColor: "currentColor",
      paddingbottom: 0,
      paddingleft: 0,
      paddingright: 0,
      paddingtop: 0,
      responsive: "resize",
      staffwidth: width - STAFF_MARGIN,
      ...lineLayout({ abcjs, barsPerLine, music, view }),
    });

    tune.setUpAudio({});
    setLoaded({ outline: outlineTune(abcjs, tune), tune });
  }, [abcjs, label, notation, view, width]);

  return {
    abcjs,
    canvasRef,
    containerRef,
    failed: !abcjs,
    outline: loaded?.outline ?? [],
    tune: loaded?.tune ?? null,
  };
}
