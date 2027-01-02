import { type DrawingBook } from "./drawing-contract";
import { type RecordedDrawing } from "./program/record-drawing";

/** What each word on a drawing says instead, by what its program writes: another language, or a person's own words. */
export type DrawingWords = Readonly<Record<string, string>>;

const TEXT = />(?<text>[^<]+)</gu;

const ENTITIES = [
  ["&lt;", "<"],
  ["&gt;", ">"],
  ["&quot;", '"'],
  ["&#39;", "'"],
  ["&amp;", "&"],
] as const;

function toPlain(text: string): string {
  return ENTITIES.reduce((plain, [entity, mark]) => plain.replaceAll(entity, mark), text);
}

function toMarkup(text: string): string {
  return ENTITIES.toReversed().reduce(
    (markup, [entity, mark]) => markup.replaceAll(mark, entity),
    text,
  );
}

/** Everything a drawing says in any of its pictures and to whoever can't see it, once each, as its program writes it. */
export function listDrawingWords({ action, pictures, places }: RecordedDrawing): string[] {
  const drawn = pictures.flatMap((markup) =>
    [...markup.matchAll(TEXT)].map(([, text = ""]) => toPlain(text).trim()),
  );

  const told = Object.values(places).flatMap(({ label, moves }) => [
    label,
    ...moves.flatMap((move) => [move.label, ...(move.stops ?? []).map((stop) => stop.label)]),
  ]);

  return [...new Set([action ?? "", ...drawn, ...told])].filter((text) => /\p{L}/u.test(text));
}

/** The words anybody can read on it, whichever of its pictures they're in, once each. */
export function listBookWords({ shapes }: Pick<DrawingBook, "shapes">): string[] {
  return [
    ...new Set(shapes.flatMap((shape) => (shape.kind === "text" ? [shape.text.trim()] : []))),
  ].filter(Boolean);
}

/** The same drawing saying other words. Its program, its places and what comes out there stay. */
export function sayOnDrawing(drawing: RecordedDrawing, words: DrawingWords): RecordedDrawing {
  const say = (text: string) => words[text] ?? text;

  const inMarkup = (markup: string) =>
    markup.replaceAll(TEXT, (whole, text: string) => {
      const plain = toPlain(text).trim();
      return words[plain] === undefined ? whole : `>${toMarkup(words[plain])}<`;
    });

  return {
    ...drawing,
    action: drawing.action && say(drawing.action),
    pictures: drawing.pictures.map((markup) => inMarkup(markup)),
    places: Object.fromEntries(
      Object.entries(drawing.places).map(([key, place]) => [
        key,
        {
          ...place,
          label: say(place.label),
          moves: place.moves.map((move) => ({
            ...move,
            label: say(move.label),
            ...(move.stops && {
              stops: move.stops.map((stop) => ({ ...stop, label: say(stop.label) })),
            }),
          })),
        },
      ]),
    ),
  };
}
