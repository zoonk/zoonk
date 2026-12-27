"use client";

import { type ActivityRendererProps } from "../activity-renderer";
import { ByEarChoice } from "./by-ear-choice";
import { GuitarBoard } from "./guitar-board";
import { PianoBoard } from "./piano-board";
import { ShownGuitar } from "./shown-guitar";
import { ShownPiano } from "./shown-piano";

/** One instrument at a time: where the fields name both, it's the piano. */
export function KeyboardFretboardActivity(props: ActivityRendererProps<"keyboardFretboard">) {
  const { check, fields } = props.content;
  const isPlayed = check.kind === "interaction";
  const isShown = props.preview || props.phase === "explore" || !(isPlayed || fields.byEar);
  const isPiano = fields.instruments.includes("piano");

  if (isShown) {
    return isPiano ? <ShownPiano {...props} /> : <ShownGuitar {...props} />;
  }

  if (!isPlayed) {
    return <ByEarChoice {...props} />;
  }

  return isPiano ? <PianoBoard {...props} /> : <GuitarBoard {...props} />;
}
