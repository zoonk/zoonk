import { type DrawingPlace } from "@zoonk/core/library/drawings/drawing-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { DRAWING_MOVE_MS, type DrawingFrame } from "../../drawings/use-drawing-run";

/** Whoever asks to see it again missed something. */
const SLOWER = 1.8;

/** Long enough to see how it was before it changes again. */
const LOOK_MS = 420;
/** Between what changes and what comes out of it. */
const CHANGED_MS = 160;
/** Between the drawing's last move and the words about it. */
const REST_MS = 250;

function hold(picture: number, ms: number): DrawingFrame {
  return { ms, picture };
}

export function slowDown(frames: readonly DrawingFrame[]): DrawingFrame[] {
  return frames.map((frame) => ({ ...frame, ms: frame.ms * SLOWER }));
}

/** What happens at a place, then a moment to see it. */
export function playPlace({ film, picture }: DrawingPlace): DrawingFrame[] {
  return [...film, hold(film.at(-1)?.picture ?? picture, REST_MS)];
}

export function movePicture(picture: number): DrawingFrame {
  return { ms: DRAWING_MOVE_MS, picture };
}

export function getPlace(drawing: LessonDrawing, place: number): DrawingPlace {
  const found = drawing.places[place];

  if (!found) {
    throw new Error(`The drawing has no place ${String(place)}`);
  }

  return found;
}

/** From how it starts to the place the press leads to, and what comes out there. */
export function playWatch({
  again,
  drawing,
  place,
  start,
}: {
  again: boolean;
  drawing: LessonDrawing;
  place: number;
  start: number;
}): DrawingFrame[] {
  const [from, to] = [getPlace(drawing, start), getPlace(drawing, place)];

  const change =
    from.picture === to.picture ? [] : [movePicture(to.picture), hold(to.picture, CHANGED_MS)];

  const frames = [...change, ...playPlace(to)];

  return again ? [hold(from.picture, LOOK_MS), ...slowDown(frames)] : frames;
}
