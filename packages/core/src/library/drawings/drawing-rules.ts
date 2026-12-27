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

  for (const key of seen) {
    const place = drawing.places[key];

    if (!place || (!drawing.action && fitsRule(works, place))) {
      continue;
    }

    for (const move of place.moves) {
      if (!only || only.includes(move.id)) {
        leadsTo(move).forEach((next) => seen.add(next));
      }
    }
  }

  return [...seen].flatMap((key) => drawing.places[key] ?? []);
}
