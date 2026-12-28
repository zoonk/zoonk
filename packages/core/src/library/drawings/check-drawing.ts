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
  if (stops) {
    // With one stop there's nowhere to drag to, and no app shows a handle for it.
    return stops.length > 1 ? stops.map((stop) => stop.to) : [];
  }

  return to ? [to] : [];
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

/** The ring goes around the element with the move's id, so a move without one can't be touched. */
function untouchable({ pictures, places }: RecordedDrawing): string[] {
  const isDrawn = (id: string, key: string) =>
    pictures[places[key]?.picture ?? -1]?.includes(` id="${id}"`) ?? false;

  const lost = Object.entries(places).flatMap(([key, { moves }]) =>
    moves
      .filter(({ id, stops = [] }) =>
        [key, ...stops.map(({ to }) => to)].some((at) => !isDrawn(id, at)),
      )
      .map(({ id }) => id),
  );

  return [...new Set(lost)].map(
    (id) => `“${id}” can be touched, and nothing drawn there has that \`id\``,
  );
}

/** Two choices whose films end alike: what the learner picked is gone from the drawing. */
function lostChoice(drawing: RecordedDrawing): string[] {
  const endings = new Map<number, string>();

  for (const next of Object.values(drawing.places).flatMap(({ moves }) =>
    moves.flatMap((move) => leadsTo(move)),
  )) {
    const place = drawing.places[next];
    const end = place && place.film.length > 0 ? lastPicture(place) : null;
    const same = end === null ? undefined : endings.get(end);

    if (same !== undefined && same !== next) {
      return [
        `what they choose is lost: ${same.replaceAll('"', "")} and ${next.replaceAll('"', "")} end in the same picture`,
      ];
    }

    if (end !== null) {
      endings.set(end, next);
    }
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
    ...untouchable(drawing),
  ];
}

type Way = { id: string; pictures: { label: string; markup: string }[] };

/** Every different way a thing can be dragged, with the picture at each of its stops. */
function draggedWays({ pictures, places }: RecordedDrawing): Way[] {
  const ways = new Map<string, Way>();

  for (const { id, stops = [] } of Object.values(places).flatMap(({ moves }) => moves)) {
    const shown = stops.flatMap(({ label, to }) => {
      const markup = pictures[places[to]?.picture ?? -1];
      return markup ? [{ label, markup }] : [];
    });

    if (shown.length > 1) {
      ways.set(`${id} ${stops.map(({ to }) => to).join(",")}`, { id, pictures: shown });
    }
  }

  return [...ways.values()];
}

/** The first two stops where what's dragged is in the same place, by their names. */
async function findStuck({ id, pictures }: Way, stage: Stage): Promise<[string, string] | null> {
  const middles = await stage.middles(
    pictures.map(({ markup }) => markup),
    id,
  );

  const at = middles.findIndex((one, index) => {
    const next = middles[index + 1];
    return one && next && Math.hypot(one[0] - next[0], one[1] - next[1]) < LEAST_STEP;
  });

  return at === -1 ? null : [pictures[at]?.label ?? "", pictures[at + 1]?.label ?? ""];
}

/** A finger can only choose between places that are apart, so what's dragged has to move. */
async function stuckIn(drawing: RecordedDrawing, stage: Stage): Promise<string[]> {
  const ways = draggedWays(drawing).slice(0, MOST_WAYS);
  const found = await Promise.all(ways.map((way) => findStuck(way, stage)));

  // Said once for each thing, whatever other ways it's stuck in.
  const said = new Set<string>();

  return ways.flatMap(({ id }, index) => {
    const stops = found[index];

    if (!stops || said.has(id)) {
      return [];
    }

    said.add(id);

    return [
      `“${id}” is dragged, and at “${stops[0]}” and “${stops[1]}” it's in the same place, so a finger can't choose between them. The element with that id has to move at least 8 from each stop to the next: when a thing grows, the id goes on the end that moves, never on the whole thing or on a box that stays`,
    ];
  });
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
