"use client";

import {
  type PlayDrawing,
  type PlayPosition,
  type PositionOf,
} from "@zoonk/core/library/instruments/play-position-contract";
import { midiToNote } from "../../_utils/music-notes";
import { useNoteNames, useStringName } from "../../_utils/use-music-labels";
import { type PlayHint } from "../../play/play-help";
import { KeysDrawing } from "./keys-drawing";
import { NeckDrawing } from "./neck-drawing";
import { HolesDrawing, SlideDrawing, ValvesDrawing } from "./wind-drawings";

function isKeys(position: PlayPosition): position is PositionOf<"keys"> {
  return position.kind === "keys";
}

/** Where the hands go, on the instrument itself. A singer's is the line they sing on, drawn by the set. */
export function InstrumentPosition({
  drawing,
  hint = null,
  isFlipped = false,
  position,
  positions,
}: {
  drawing: PlayDrawing;
  /** Set once help lights up the place to play. */
  hint?: PlayHint | null;
  /** For a learner who holds the neck in the right hand. */
  isFlipped?: boolean;
  position: PlayPosition;
  /** Everything the part plays, so the drawing stays still while the hands move. */
  positions?: readonly PlayPosition[];
}) {
  const { display } = useNoteNames();
  const stringName = useStringName();
  const played = positions ?? [position];
  const isHinted = (midi: number) => hint !== null && (hint.midi === null || hint.midi === midi);

  if (drawing.kind === "frets" || drawing.kind === "string") {
    return (
      <NeckDrawing
        hasFrets={drawing.kind === "frets"}
        isFlipped={isFlipped}
        isHinted={isHinted}
        names={drawing.strings.map((string) => stringName(string.written))}
        openMidis={drawing.strings.map((string) => string.midi)}
        position={position}
        positions={played}
      />
    );
  }

  if (position.kind === "keys") {
    return (
      <KeysDrawing
        isHinted={isHinted}
        nameOf={(midi) => display(midiToNote(midi))}
        position={position}
        positions={played.filter((item) => isKeys(item))}
      />
    );
  }

  if (position.kind === "valves" && drawing.kind === "valves") {
    return <ValvesDrawing isHinted={hint !== null} position={position} valves={drawing.valves} />;
  }

  if (position.kind === "slide" && drawing.kind === "slide") {
    return (
      <SlideDrawing isHinted={hint !== null} position={position} positions={drawing.positions} />
    );
  }

  return position.kind === "holes" && drawing.kind === "holes" ? (
    <HolesDrawing holes={drawing.holes} isHinted={hint !== null} position={position} />
  ) : null;
}
