/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
/** The objects, each on the film's circle, and what each one does on its own while it's there. */
import {
  RADIUS,
  center,
  clamp,
  disc,
  ease,
  photo,
  piece,
  windowLight,
} from "../../../full-circle/table.mts";
import { type Layer, type Moment, type Shot } from "../../../stage.mts";
import { type Word } from "../words.mts";
import { say, seconds, shade } from "./scene.mts";

type Subject = { layers: (now: Moment) => Layer[]; lit: number };

/** One of a set of pictures drawn a frame apart. */
const step = (beat: number, frames: number) => Math.floor(clamp(beat * 12, 0, frames - 1) + 1e-6);

function clockHand(now: Moment): Layer {
  const { x, y } = center(now);
  const tick = Math.floor(now.beat * 2 + 1e-6);
  const settle = 1 + 0.6 * Math.max(0, 0.16 - ((now.beat * 2) % 1));

  return {
    height: RADIUS,
    html: `<div style="position:absolute;left:-3px;top:-${RADIUS * 0.68}px;width:6px;height:${RADIUS * 0.86}px;border-radius:3px;background:#c8301f;box-shadow:5px 7px 4px rgb(0 0 0/.35)"></div><div style="position:absolute;left:-13px;top:-13px;width:26px;height:26px;border-radius:50%;background:#c8301f"></div>`,
    id: "hand",
    origin: "0 0",
    rotate: 48 + (tick + settle) * 6,
    width: 1,
    x,
    y,
  };
}

/** Light sliding once across metal or glass. */
function glint(now: Moment, reach: number, beats = 1): Layer {
  const { x, y } = center(now);
  const at = -40 + (180 * now.beat) / beats;

  return {
    clip: `circle(${RADIUS * reach}px at ${RADIUS}px ${RADIUS}px)`,
    height: RADIUS * 2,
    html: `<div style="width:100%;height:100%;background:linear-gradient(112deg,transparent ${at - 24}%,rgb(255 246 214/.6) ${at}%,transparent ${at + 24}%)"></div>`,
    id: "glint",
    width: RADIUS * 2,
    x: x - RADIUS,
    y: y - RADIUS,
  };
}

/** Most of them just turn, by so many degrees a beat. The rest of the photo stays where it is. */
const turning =
  (name: string, turn: number, reach = 0.985) =>
  (now: Moment) => [photo(now, name), disc(now, name, { reach, turn: turn * now.beat })];

/** The ones whose photo is already full of sun, or of space, take no more light from the window. */
const SUBJECTS = {
  astrolabe: { layers: turning("astrolabe", 7, 0.62), lit: 0.5 },
  athena: { layers: (now) => [photo(now, "athena"), glint(now, 0.97, 2)], lit: 0.6 },
  cells: { layers: turning("cells", 9), lit: 0 },
  clock: { layers: (now) => [photo(now, "clock"), clockHand(now)], lit: 0 },
  compass: { layers: turning("compass", -9, 0.8), lit: 0.5 },
  dome: { layers: turning("dome", 12), lit: 0 },
  earth: { layers: turning("earth", -2, 0.995), lit: 0 },
  eye: {
    layers: (now) => [
      photo(now, "eye"),
      piece(now, `eye-open${step(now.beat - 0.25, 13)}`, { left: -0.8, top: -0.8, width: 1.6 }),
    ],
    lit: 0,
  },
  glass: { layers: (now) => [photo(now, "glass"), glint(now, 0.96, 0.6)], lit: 0.5 },
  latte: { layers: turning("latte", 9, 0.52), lit: 0 },
  moon: {
    layers: (now) => {
      const back = 0.16 * (1 - now.beat);
      const top = -0.25 + back * 0.28;

      return [
        photo(now, "moonbare"),
        piece(now, "plane", { left: -0.2 + back, top, type: "png", width: 1.2 }),
      ];
    },
    lit: 0,
  },
  orange: { layers: turning("orange", 5, 0.9), lit: 0.4 },
  petri: { layers: turning("petri", 8, 0.95), lit: 0.4 },
  pizza: {
    layers: (now) => {
      const out = 0.24 * ease(now.beat, 0.5, 1.4);
      const spot = { left: -0.12 + out, top: -0.12 + out * 0.8, type: "png" };

      return now.beat < 0.5
        ? [photo(now, "pizza")]
        : [
            photo(now, "pizzacut"),
            { ...piece(now, "sliceshade", { ...spot, width: 1.47 }), id: "slice-shade" },
            piece(now, "slice", { ...spot, width: 1.24 }),
          ];
    },
    lit: 0.6,
  },
  record: { layers: turning("record", 100, 0.311), lit: 0.7 },
  rose: { layers: turning("rose", 14), lit: 0 },
  sun: { layers: turning("sun", 6), lit: 0 },
  venus: { layers: turning("venus", 9, 0.995), lit: 0 },
  watch: { layers: (now) => [photo(now, "watch"), glint(now, 0.9, 0.5)], lit: 0.5 },
  wheelbook: { layers: turning("wheelbook", 22, 0.99), lit: 0.3 },
  window: { layers: turning("window", 3, 0.93), lit: 0 },
} as const satisfies Record<string, Subject>;

export type SubjectName = keyof typeof SUBJECTS;

const see = (now: Moment, name: SubjectName) => {
  const { layers, lit }: Subject = SUBJECTS[name];
  return [...layers(now), ...(lit ? windowLight(now, seconds(now.beat), { strength: lit }) : [])];
};

/** What a quarter of a pizza is, written beside it, or under the words on the vertical cut. */
export const quarter: Shot = {
  beats: 2,
  draw: (now) => {
    const { x, y } = center(now);
    const foot = now.pick(650, 500);
    const share = ease(now.beat, 1, 1.5);

    const label: Layer = {
      html: `<div style="font-size:150px;font-weight:800;letter-spacing:-.05em;line-height:1;color:#fff;white-space:nowrap;text-shadow:0 2px 5px rgb(0 0 0/.4),0 6px 44px rgb(0 0 0/.6)">25%</div>`,
      id: "quarter",
      opacity: share,
      width: 400,
      x: now.pick(x + 560, 120),
      y: now.pick(y + 130, 505) + 24 * (1 - share),
    };

    return {
      layers: [
        ...see(now, "pizza"),
        ...shade(now, "slice", { foot, on: "cloth" }),
        ...say(now, "slice", { foot }),
        label,
      ],
    };
  },
  name: "pizza",
};

/** Pictures with detail under the words, which need a little shade to be read. */
const BUSY = new Set<SubjectName>(["clock", "eye", "window", "wheelbook"]);

const caption = (now: Moment, name: SubjectName, word: Word) => [
  ...(BUSY.has(name) ? shade(now, word) : []),
  ...say(now, word),
];

/** An object for a few beats, with its part of the sentence. */
export const object = (
  name: SubjectName,
  beats: number,
  word?: Word,
  shot: string = name,
): Shot => ({
  beats,
  draw: (now) => ({ layers: [...see(now, name), ...(word ? caption(now, name, word) : [])] }),
  name: shot,
});

/** Each one's first beat in the fastest run of the film: four a second, then six. */
const RUN = [
  "venus",
  "cells",
  "dome",
  "wheelbook",
  "window",
  "rose",
  "glass",
  "sun",
  "clock",
  "petri",
  "astrolabe",
  "moon",
  "eye",
] as const satisfies readonly SubjectName[];

const SLOWER = 4;

const startOf = (index: number) => (index < SLOWER ? index / 2 : SLOWER / 2 + (index - SLOWER) / 3);

/** Everything there is to know, faster and faster, and then a stop on the eye, opening. */
export const run: Shot = {
  beats: 6,
  draw: (now) => {
    const index = RUN.findLastIndex((_, place) => now.beat >= startOf(place) - 1e-6);
    const name = RUN[index] ?? "eye";
    const beat = now.beat - startOf(index);

    return { layers: [...see({ ...now, beat }, name), ...caption(now, name, "anything")] };
  },
  name: "run",
};

/** The picture people see before they press play. */
export const cover: Shot = {
  beats: 1,
  draw: (now) => {
    const zoom = now.pick(1.32, 1.2);
    const { x, y } = center(now);

    return {
      layers: [
        ...see({ ...now, beat: 2 }, "eye").map((layer) => ({
          ...layer,
          origin: `${x - layer.x}px ${y - layer.y}px`,
          scale: zoom,
          x: layer.x + now.pick(300, 0),
          y: layer.y + now.pick(20, 160),
        })),
        ...shade(now, "anything"),
        ...say(now, "anything", { foot: 690 }).map((layer) => ({
          ...layer,
          origin: "0 100%",
          scale: 1.45,
        })),
      ],
    };
  },
  name: "cover",
};
