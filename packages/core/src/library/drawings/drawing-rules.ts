import "server-only";
import { type DrawingRule } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { leadsTo } from "./check-drawing";
import {
  type DrawingState,
  type RecordedDrawing,
  type RecordedPlace,
  stateKey,
} from "./program/record-drawing";

/** Whether what's set or what comes out at a place is what a rule the writer gave asks for. */
export function fitsRule(rule: DrawingRule, place: RecordedPlace): boolean {
  const all: Record<string, unknown> = { ...place.state, ...place.result };

  return Object.entries(rule).every(([name, wanted]) =>
    Array.isArray(wanted) ? wanted.some((one) => one === all[name]) : all[name] === wanted,
  );
}

/**
 * Every place a finger gets to from where a try opens, through the moves it's allowed. Where
 * touching the drawing is the try, one that works ends it.
 */
export function placesFrom({
  drawing,
  only,
  start,
  works,
}: {
  drawing: RecordedDrawing;
  only?: readonly string[];
  start: DrawingState;
  works: DrawingRule;
}): RecordedPlace[] {
  const first = stateKey({ ...drawing.start, ...start });
  const seen = new Set(drawing.places[first] ? [first] : []);

  const nextFrom = (key: string): string[] => {
    const place = drawing.places[key];
    const isOver = !drawing.action && place && fitsRule(works, place);

    return place && !isOver
      ? place.moves.filter(({ id }) => !only || only.includes(id)).flatMap((move) => leadsTo(move))
      : [];
  };

  for (const key of seen) {
    nextFrom(key).forEach((next) => seen.add(next));
  }

  return [...seen].flatMap((key) => drawing.places[key] ?? []);
}
