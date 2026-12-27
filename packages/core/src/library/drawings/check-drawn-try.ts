import "server-only";
import { type DrawnTry } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { fitsRule, placesFrom } from "./drawing-rules";
import { type Note, type Notes, checkState, short } from "./drawn-lesson-notes";
import { type RecordedDrawing } from "./program/record-drawing";

function checkRules(
  { drawing, one, where }: { drawing: RecordedDrawing; one: DrawnTry; where: string },
  note: Note,
): void {
  const results = new Set(
    Object.values(drawing.places).flatMap(({ result }) => Object.keys(result)),
  );

  const rules = [
    ["works", one.works.when],
    ...one.misses.map(({ when }, index) => [`misses[${String(index)}]`, when] as const),
  ] as const;

  for (const [name, rule] of rules) {
    for (const field of Object.keys(rule)) {
      if (!(field in drawing.start) && !results.has(field)) {
        note(`${where}.${name}.when`, `nothing on the drawing is called “${field}”`);
      }
    }
  }
}

export function checkTry(
  {
    drawing,
    index,
    one,
    total,
  }: { drawing: RecordedDrawing; index: number; one: DrawnTry; total: number },
  notes: Notes,
): void {
  const { hint, note } = notes;
  const where = `practice[${String(index)}]`;
  const rule = one.works.when;
  const from = checkState({ drawing, notes, where: `${where}.start` }, one.start);

  notes.fits(`${where}.ask`, one.ask, "ask");
  notes.fits(`${where}.text`, one.text, "tryText");
  notes.fits(`${where}.works.line`, one.works.line, "line");
  notes.fits(`${where}.works.word`, one.works.word, "word");

  for (const [at, { line, word }] of one.misses.entries()) {
    notes.fits(`${where}.misses[${String(at)}].line`, line, "line");
    notes.fits(`${where}.misses[${String(at)}].word`, word, "word");
  }

  if (!from) {
    return;
  }

  checkRules({ drawing, one, where }, note);

  for (const id of one.only ?? []) {
    if (!from.moves.some((move) => move.id === id)) {
      note(`${where}.only`, `nothing called “${id}” can be touched there`);
    }
  }

  const places = placesFrom({ drawing, only: one.only, start: one.start });

  const stuck = places.find(
    ({ state }) =>
      !placesFrom({ drawing, only: one.only, start: state }).some((place) => fitsRule(rule, place)),
  );

  if (stuck === from) {
    note(`${where}.works.when`, `nobody can get to ${short(rule)} from ${short(one.start)}`);
  } else if (stuck && !one.surprise) {
    note(
      where,
      `whoever gets to ${short(stuck.state)} can't get to ${short(rule)} anymore: open it where every choice can be taken back`,
    );
  }

  if (one.surprise && !fitsRule(rule, from)) {
    note(
      `${where}.start`,
      "on the surprise the move is already set up, so `start` has to fit `works`",
    );
  }

  if (!one.surprise && fitsRule(rule, from)) {
    hint(`${where}.start`, "it's already right as it opens");
  }

  if (one.surprise && index !== total - 2) {
    hint(where, "the surprise is followed by its own fix, on the last screen");
  }

  const lost = places.filter(
    (place) =>
      place !== from &&
      !fitsRule(rule, place) &&
      !one.misses.some(({ when }) => fitsRule(when, place)),
  );

  if (lost.length > 0 && !one.other && !one.surprise) {
    note(
      where,
      `no answer for ${lost
        .slice(0, 3)
        .map(({ state }) => short(state))
        .join(", ")}: add a miss or \`other\``,
    );
  }

  for (const [at, { when }] of one.misses.entries()) {
    if (!places.some((place) => fitsRule(when, place))) {
      hint(`${where}.misses[${String(at)}]`, `nobody gets to ${short(when)}: take it out`);
    }
  }
}
