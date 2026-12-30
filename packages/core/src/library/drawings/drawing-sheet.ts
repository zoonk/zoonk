import "server-only";
import { type Moment, toShown } from "./book-picture";
import { type DrawingBook } from "./drawing-contract";
import { type Stage } from "./page/open-stage";
import {
  type RecordedDrawing,
  type RecordedPlace,
  lastPicture,
  placeAt,
  stateKey,
} from "./program/record-drawing";

const MOST_SHOWN = 9;
const FEW_SHOWN = 5;
const LEAST_RESULTS = 4;
/** The film is cut in this many parts, and the picture at each cut is shown. */
const FILM_PARTS = 3;

function short(value: unknown): string {
  return JSON.stringify(value).replaceAll('"', "");
}

/** Collects pictures once each, in the order they're asked for, and once more with a ring on it. */
function album() {
  const shown: Moment[] = [];
  const seen = new Set<string>();

  return {
    add: ({ picture, touched, ...one }: Moment) => {
      const key = `${String(picture)}${touched?.length ? " ring" : ""}`;

      if (picture !== null && !seen.has(key)) {
        seen.add(key);
        shown.push({ ...one, picture, touched });
      }
    },
    items: () => shown.slice(0, MOST_SHOWN),
    size: () => shown.length,
  };
}

type Album = ReturnType<typeof album>;

/** The way there, in the longest film the drawing has. */
function addFilm(pages: Album, places: readonly RecordedPlace[]): void {
  const longest = places.toSorted((a, b) => b.film.length - a.film.length)[0];

  if (longest && longest.film.length > 2) {
    for (let part = 1; part < FILM_PARTS; part += 1) {
      const at = Math.min(
        longest.film.length - 2,
        Math.floor((longest.film.length * part) / FILM_PARTS),
      );

      pages.add({
        label: `on the way, from ${short(longest.state)}: moment ${String(at + 1)} of ${String(longest.film.length)}`,
        picture: longest.film[at]?.picture ?? null,
      });
    }
  }

  for (const place of places) {
    if (pages.size() < FEW_SHOWN) {
      pages.add({ label: `at ${short(place.state)}`, picture: place.picture });
    }
  }
}

function addTry(pages: Album, place: RecordedPlace | undefined, label: string): void {
  const touched = place?.moves.map(({ id }) => id) ?? [];

  if (place && touched.length > 0) {
    pages.add({
      label: `${label}, with a ring on what can be touched`,
      picture: place.picture,
      touched,
    });
  }
}

/**
 * What there is to see of a drawing in as few pictures as it takes: as it opens, how each case ends,
 * where the learner tries alone, the other results, and the way there in its longest film.
 */
function mainPictures(
  drawing: RecordedDrawing,
  { hasSurprise }: { hasSurprise: boolean },
): Moment[] {
  const places = Object.values(drawing.places);
  const [first] = places;
  const pages = album();

  if (!first) {
    return [];
  }

  pages.add({ label: "as it opens", picture: first.picture });

  for (const [index, state] of drawing.cases.entries()) {
    const place = placeAt(drawing, state);
    const isSurprise = hasSurprise && index === drawing.cases.length - 1;

    pages.add({
      label: `${isSurprise ? "the surprise" : `case ${String(index + 1)}`}, as it ends, from ${short(state)}`,
      picture: place ? lastPicture(place) : null,
    });
  }

  for (const state of drawing.tries.slice(0, 2)) {
    addTry(pages, placeAt(drawing, state), `a try, as it opens, from ${short(state)}`);
  }

  if (drawing.tries.length === 0) {
    addTry(pages, first, "as it opens to be touched");
  }

  const results = new Map(places.map((place) => [short(place.result), place]));
  const enough = Math.max(LEAST_RESULTS, drawing.cases.length + 2);

  for (const [result, place] of results) {
    if (pages.size() < enough) {
      pages.add({
        label: `${place.film.length > 0 ? "after the button" : "after touching"}, from ${short(place.state)}: ${result}`,
        picture: lastPicture(place),
        ...(place.moves.length > 0 && { touched: [] }),
      });
    }
  }

  addFilm(pages, places);

  return pages.items();
}

export type DrawingSheet = { found: string[]; labels: string[]; sheet: Buffer };

/** The drawing's main pictures side by side, what each one is, and what nearly touches in them. */
export async function photographDrawing({
  book,
  drawing,
  hasSurprise,
  stage,
}: {
  book: DrawingBook;
  drawing: RecordedDrawing;
  hasSurprise: boolean;
  stage: Stage;
}): Promise<DrawingSheet> {
  const shown = mainPictures(drawing, { hasSurprise });

  return {
    found: await stage.hints(shown.map(({ picture }) => drawing.pictures[picture ?? -1] ?? "")),
    labels: shown.map(({ label }) => label),
    sheet: await stage.shoot(
      shown.map((moment) => toShown(book, moment)),
      { columns: shown.length > LEAST_RESULTS ? 3 : 2 },
    ),
  };
}

const MOST_DESCRIBED = 70;

/** The drawing as its writer reads it: its program, then every place and what comes out there. */
export function describeDrawing(program: string, drawing: RecordedDrawing): string {
  const places = Object.values(drawing.places);

  const lines = places.slice(0, MOST_DESCRIBED).map(({ film, label, moves, result, state }) => {
    const set = moves.map(
      ({ id, label: does, stops }) =>
        `\`${id}\` (${does}${stops ? `, ${String(stops.length)} stops` : ""})`,
    );

    return `- ${JSON.stringify(state)} → ${JSON.stringify(result)}${label ? ` “${label}”` : ""}${set.length > 0 ? ` Can set: ${set.join(", ")}` : ""}${film.length > 0 ? "" : " No button here."}`;
  });

  const cases = drawing.cases.map((state) => `- ${stateKey(state)}`);
  const tries = drawing.tries.map((state) => `- ${stateKey(state)}`);

  return `\`\`\`tsx
${program.trim()}
\`\`\`

The button on it: “${drawing.action}”.

What to set for each of its \`cases\`, in order:
${cases.join("\n")}

Where each of its \`tries\` opens, in order:
${tries.join("\n") || "- None."}

PLACES${places.length > MOST_DESCRIBED ? ` (the first ${String(MOST_DESCRIBED)} of ${String(places.length)})` : ""}, with what comes out:
${lines.join("\n")}`;
}
