import "server-only";
import { type Stage } from "./page/open-stage";
import {
  type RecordedDrawing,
  type RecordedMove,
  lastPicture,
  placeAt,
  stateKey,
} from "./program/record-drawing";

/** More than enough to find what's wrong, and quick to lay out. */
const MOST_MEASURED = 240;
const MOST_WAYS = 16;
/** Closer than this, a finger can't choose between two stops. */
const LEAST_STEP = 7;

export type DrawingProblems = {
  /** It can't go out like this. */
  broken: string[];
  /** What a ruler found: it's fixed when it can be. */
  found: string[];
};

export function leadsTo({ stops, to }: RecordedMove): string[] {
  return stops ? stops.map((stop) => stop.to) : to ? [to] : [];
}

function reachable(drawing: RecordedDrawing, from: string): string[] {
  const seen = new Set([from]);

  for (const key of seen) {
    for (const next of (drawing.places[key]?.moves ?? []).flatMap((move) => leadsTo(move))) {
      seen.add(next);
    }
  }

  return [...seen];
}

function caseProblems(drawing: RecordedDrawing, cases: number): string[] {
  const ends = drawing.cases.map((state) => {
    const place = placeAt(drawing, state);
    return place ? lastPicture(place) : null;
  });

  return [
    ...(drawing.cases.length === cases
      ? []
      : [
          `\`cases\` in the program has ${String(drawing.cases.length)} and the plan has ${String(cases)}: one for each, the surprise included`,
        ]),
    ...ends.flatMap((end, index) =>
      end !== null && ends.indexOf(end) !== index
        ? [
            `case ${String(index + 1)} ends in the same picture as case ${String(ends.indexOf(end) + 1)}`,
          ]
        : [],
    ),
  ];
}

function tryProblems(drawing: RecordedDrawing): string[] {
  const canBeSet = Object.values(drawing.places).some(({ moves }) => moves.length > 0);

  if (canBeSet && drawing.tries.length === 0) {
    return ["something can be set and there are no `tries`: say where each one opens"];
  }

  return drawing.tries.flatMap((state, index) => {
    const places = reachable(drawing, stateKey({ ...drawing.start, ...state }));

    if (places.length < 2) {
      return [`try ${String(index + 1)}: there's nothing to touch there`];
    }

    const results = new Set(places.map((key) => JSON.stringify(drawing.places[key]?.result ?? {})));

    return results.size < 2
      ? [
          `try ${String(index + 1)}: whatever they set, \`result\` comes out the same, so there's no right and wrong. It's read at the end of the film`,
        ]
      : [];
  });
}

/** Two choices whose films end alike: what the learner picked is gone from the drawing. */
function lostChoice(drawing: RecordedDrawing): string[] {
  const endings = new Map<number, string>();

  for (const next of Object.values(drawing.places).flatMap(({ moves }) =>
    moves.flatMap((move) => leadsTo(move)),
  )) {
    const place = drawing.places[next];
    const end = place && place.film.length > 0 ? lastPicture(place) : null;

    if (end === null) {
      continue;
    }

    const same = endings.get(end);

    if (same !== undefined && same !== next) {
      return [
        `what they choose is lost: ${same.replaceAll('"', "")} and ${next.replaceAll('"', "")} end in the same picture`,
      ];
    }

    endings.set(end, next);
  }

  return [];
}

function brokenIn(drawing: RecordedDrawing, cases: number): string[] {
  if (drawing.problems.length > 0) {
    return drawing.problems;
  }

  return [
    ...(drawing.action
      ? []
      : [
          "there's no button: add `act`, with what comes out set by its film, so that before it nobody sees the result",
        ]),
    ...caseProblems(drawing, cases),
    ...tryProblems(drawing),
    ...lostChoice(drawing),
  ];
}

/** A finger can only choose between places that are apart, so what's dragged has to move. */
async function stuckIn(drawing: RecordedDrawing, stage: Stage): Promise<string[]> {
  const ways = new Map(
    Object.values(drawing.places)
      .flatMap(({ moves }) => moves)
      .flatMap(({ id, stops = [] }) => {
        const pictures = stops.flatMap(({ label, to }) => {
          const place = drawing.places[to];
          const markup = place?.picture == null ? null : drawing.pictures[place.picture];
          return markup ? [{ label, markup }] : [];
        });

        return pictures.length > 1
          ? [[`${id} ${stops.map(({ to }) => to).join()}`, { id, pictures }] as const]
          : [];
      }),
  );

  const stuck = new Map<string, string>();

  for (const { id, pictures } of [...ways.values()].slice(0, MOST_WAYS)) {
    if (stuck.has(id)) {
      continue;
    }

    // oxlint-disable-next-line no-await-in-loop -- They share one page.
    const middles = await stage.middles(
      pictures.map(({ markup }) => markup),
      id,
    );

    const at = middles.findIndex((one, index) => {
      const next = middles[index + 1];
      return one && next && Math.hypot(one[0] - next[0], one[1] - next[1]) < LEAST_STEP;
    });

    if (at !== -1) {
      stuck.set(
        id,
        `“${id}” is dragged, and at “${pictures[at]?.label ?? ""}” and “${pictures[at + 1]?.label ?? ""}” it's in the same place, so a finger can't choose between them. The element with that id has to move at least 8 from each stop to the next: when a thing grows, the id goes on the end that moves, never on the whole thing or on a box that stays`,
      );
    }
  }

  return [...stuck.values()];
}

/** What code can say about a drawing: it runs, it has every case, nobody gets stuck in it, and it reads. */
export async function checkDrawing({
  cases,
  drawing,
  stage,
}: {
  /** How many the plan has. */
  cases: number;
  drawing: RecordedDrawing;
  stage: Stage;
}): Promise<DrawingProblems> {
  const broken = brokenIn(drawing, cases);

  if (drawing.pictures.length === 0) {
    return { broken, found: [] };
  }

  const found = await stage.measure(drawing.pictures.slice(0, MOST_MEASURED));
  const stuck = drawing.problems.length > 0 ? [] : await stuckIn(drawing, stage);

  return { broken: [...broken, ...stuck], found };
}
