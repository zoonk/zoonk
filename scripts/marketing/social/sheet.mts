import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  GROUNDS,
  type Ground,
  at,
  data,
  escape,
  grid,
  headline,
  storeStyle,
} from "../store/composition.mts";
import { type Lang, PIECE_SCALE, type PieceId } from "./pieces.mts";

/** Design units and the pixels each becomes. A post is drawn at a phone's scale, as the store's are. */
export const FORMATS = {
  "16x9": { height: 360, scale: 2.5, width: 640 },
  "4x5": { height: 500, scale: 2.7, width: 400 },
  "9x16": { height: 711.12, scale: 2.7, width: 400 },
} as const;

export type Format = keyof typeof FORMATS;

/** The lesson tools and characters the store pictures use too, captured once for every language. */
type Art =
  | "balance"
  | "curve"
  | "formulaModel-simulation"
  | "geometryBoard"
  | "moleculeBuilder"
  | "numberLine"
  | "triangle"
  | "world";

type Mood = "cheer" | "happy" | "kind" | "sleepy" | "think" | "wow";

type Place = { id?: string; turn?: number; width: number; x: number; y: number };

/** `cut` keeps only a piece's top, in the app's own pixels. */
type Cut = { cut?: number; tint?: string };

/** Where a PNG's header holds its width. */
const PNG_WIDTH = 16;

function picture(file: string, place: Place & Cut) {
  const { cut, id = "", tint = "white", turn = 0, width, x, y } = place;
  const drawn = cut ? readFileSync(file).readUInt32BE(PNG_WIDTH) / PIECE_SCALE : width;
  const height = cut ? `height:${(cut * width) / drawn}px;` : "";

  return `<div class="tile" id="${id}" style="${at(x, y, width, turn)}${height}border-radius:16px;background:${tint}"><img src="${data(file)}"></div>`;
}

export type Kit = ReturnType<typeof kit>;

export function kit(source: string, lang: Lang) {
  const world = join(import.meta.dirname, "../studio/public/marketing/store/earth.svg");

  function character(name: string, { id = "", turn = 0, width, x, y }: Place) {
    const drawing = data(join(source, "art", `${name}.svg`));
    return `<img class="art" id="${id}" style="${at(x, y, width, turn)}" src="${drawing}">`;
  }

  return {
    art: (name: Art, place: Place) =>
      picture(name === "world" ? world : join(source, "art", `${name}.png`), place),
    piece: (name: PieceId, place: Place & Cut) => picture(join(source, lang, `${name}.png`), place),
    /** One of the clip's own captures. */
    shot: (name: string, place: Place & Cut) => picture(join(source, lang, `${name}.png`), place),
    trickster: (mood: "defeated" | "sly", place: Place) => character(`trickster-${mood}`, place),
    zu: (mood: Mood, place: Place) => character(`zu-${mood}`, place),
  };
}

export function title(
  ground: Ground,
  rows: readonly [string, string],
  { plus, size, width, x, y }: { plus?: string; size: number; width: number; x: number; y: number },
) {
  const look = GROUNDS[ground];
  const note = plus ? `<p style="${at(x, y, width)}color:${look.color}">${escape(plus)}</p>` : "";

  return headline(look, rows, `${at(x, y, width)}font-size:${size}px;`) + note;
}

export function sheet({
  body,
  format,
  ground,
  lang,
}: {
  body: string;
  format: Format;
  ground: Ground;
  lang: Lang;
}) {
  const { height, scale, width } = FORMATS[format];
  const { bg, dark } = GROUNDS[ground];

  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>${storeStyle}</style></head><body><main style="transform:scale(${scale});width:${width}px;height:${height}px;background:${bg}">${dark ? grid : ""}${body}</main></body></html>`;
}
