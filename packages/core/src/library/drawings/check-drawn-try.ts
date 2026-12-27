import "server-only";
import { type DrawnTry } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { fitsRule, placesFrom } from "./drawing-rules";
import { type Note, type Notes, checkState, short } from "./drawn-lesson-notes";
import { type RecordedDrawing, type RecordedPlace } from "./program/record-drawing";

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

/** Whatever they choose, what works is still ahead of them. */
function checkWayOut(
  {
    drawing,
    one: { only, start, surprise, works },
    places,
    where,
  }: {
    drawing: RecordedDrawing;
    one: DrawnTry;
    /** Every one they can get to, the first is where it opens. */
    places: readonly RecordedPlace[];
    where: string;
  },
  note: Note,
): void {
  const stuck = places.find(
    ({ state }) =>
      !placesFrom({ drawing, only, start: state }).some((place) => fitsRule(works.when, place)),
  );

  if (stuck && stuck === places[0]) {
    note(`${where}.works.when`, `nobody can get to ${short(works.when)} from ${short(start)}`);
  } else if (stuck && !surprise) {
    note(
      where,
      `whoever gets to ${short(stuck.state)} can't get to ${short(works.when)} anymore: open it where every choice can be taken back`,
    );
  }
}

function checkStart(
  {
    from,
    index,
    one,
    total,
    where,
  }: { from: RecordedPlace; index: number; one: DrawnTry; total: number; where: string },
  { hint, note }: Notes,
): void {
  const isRight = fitsRule(one.works.when, from);

  if (one.surprise && !isRight) {
    note(
      `${where}.start`,
      "on the surprise the move is already set up, so `start` has to fit `works`",
    );
  }

  if (!one.surprise && isRight) {
    hint(`${where}.start`, "it's already right as it opens");
  }

  if (one.surprise && index !== total - 2) {
    hint(where, "the surprise is followed by its own fix, on the last screen");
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

  checkWayOut({ drawing, one, places, where }, note);

  checkStart({ from, index, one, total, where }, notes);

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
