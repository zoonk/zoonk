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

function nextPlaces({
  key,
  only,
  places,
}: {
  key: string;
  only?: readonly string[];
  places: RecordedDrawing["places"];
}): string[] {
  return (places[key]?.moves ?? [])
    .filter(({ id }) => !only || only.includes(id))
    .flatMap((move) => leadsTo(move));
}

/** Every place a finger gets to from where a try opens, through the moves it's allowed. */
export function placesFrom({
  drawing,
  only,
  start,
}: {
  drawing: RecordedDrawing;
  only?: readonly string[];
  start: DrawingState;
}): RecordedPlace[] {
  const first = stateKey({ ...drawing.start, ...start });
  const seen = new Set(drawing.places[first] ? [first] : []);

  for (const key of seen) {
    nextPlaces({ key, only, places: drawing.places }).forEach((next) => seen.add(next));
  }

  return [...seen].flatMap((key) => drawing.places[key] ?? []);
}
