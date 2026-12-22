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
  sunlight,
} from "../../../full-circle/table.mts";
import { type Layer, type Moment, type Shot } from "../../../stage.mts";
import { type Word } from "../words.mts";
import { say, seconds } from "./scene.mts";

type Subject = { layers: (now: Moment) => Layer[]; sun: number };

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

/** Light sliding once across metal or glaze. */
function glint(now: Moment, reach: number): Layer {
  const { x, y } = center(now);
  const at = -60 + 220 * (now.beat % 1);

  return {
    clip: `circle(${RADIUS * reach}px at ${RADIUS}px ${RADIUS}px)`,
    height: RADIUS * 2,
    html: `<div style="width:100%;height:100%;background:linear-gradient(112deg,transparent ${at - 26}%,rgb(255 236 190/.55) ${at}%,transparent ${at + 26}%)"></div>`,
    id: "glint",
    width: RADIUS * 2,
    x: x - RADIUS,
    y: y - RADIUS,
  };
}

const SUBJECTS = {
  clock: { layers: (now) => [photo(now, "clock"), clockHand(now)], sun: 0 },
  coffee: {
    layers: (now) => [
      photo(now, "coffee"),
      piece(now, `coffee-ring${step(now.beat, 24)}`, { left: -0.9, top: -0.9, width: 1.8 }),
    ],
    sun: 0.22,
  },
  coin: { layers: (now) => [photo(now, "coin"), glint(now, 0.98)], sun: 0.4 },
  dome: { layers: (now) => [photo(now, "dome")], sun: 0 },
  earth: {
    layers: (now) => [
      photo(now, "earth"),
      disc(now, "earth", { reach: 0.995, turn: -2 * now.beat }),
    ],
    sun: 0,
  },
  eye: {
    layers: (now) => [
      photo(now, "eye"),
      piece(now, `eye-open${step(now.beat - 0.35, 13)}`, { left: -0.8, top: -0.8, width: 1.6 }),
    ],
    sun: 0,
  },
  latte: {
    layers: (now) => [
      photo(now, "latte"),
      disc(now, "latte", { reach: 0.86, turn: 14 * now.beat }),
    ],
    sun: 0.3,
  },
  moon: {
    layers: (now) => {
      const back = 0.16 * (1 - now.beat);
      const top = -0.25 + back * 0.28;

      return [
        photo(now, "moonbare"),
        piece(now, "plane", { left: -0.2 + back, top, type: "png", width: 1.2 }),
      ];
    },
    sun: 0,
  },
  orange: {
    layers: (now) => [
      photo(now, "orange"),
      disc(now, "orange", { reach: 0.9, turn: 5 * ease(now.beat, 0, 1) }),
    ],
    sun: 0.18,
  },
  petri: {
    layers: (now) => [photo(now, "petri"), disc(now, "petri", { reach: 0.99, turn: 6 * now.beat })],
    sun: 0,
  },
  pizza: {
    layers: (now) => {
      const out = 0.26 * ease(now.beat, 0.5, 1.4);

      return now.beat < 0.5
        ? [photo(now, "pizza")]
        : [
            photo(now, "pizzacut"),
            {
              ...piece(now, "slice", { left: out, top: out * 0.86, type: "png", width: 1.05 }),
              shadow: 6 + 16 * Math.sin(Math.PI * clamp(out / 0.26)),
            },
          ];
    },
    sun: 0.36,
  },
  plate: { layers: (now) => [photo(now, "plate"), glint(now, 0.96)], sun: 0.4 },
  record: {
    layers: (now) => [
      photo(now, "record"),
      disc(now, "record", { reach: 0.311, turn: 100 * now.beat }),
    ],
    sun: 0.4,
  },
  wheel: { layers: (now) => [photo(now, "wheel")], sun: 0.2 },
} as const satisfies Record<string, Subject>;

export type SubjectName = keyof typeof SUBJECTS;

const see = (now: Moment, name: SubjectName) => {
  const { layers, sun }: Subject = SUBJECTS[name];
  return [...layers(now), ...(sun ? sunlight(now, seconds(now.beat), { strength: sun }) : [])];
};

/** What a quarter of a pizza is, written beside it. */
export const quarter: Shot = {
  beats: 2,
  draw: (now) => {
    const { x, y } = center(now);
    const share = ease(now.beat, 1, 1.5);

    const label: Layer = {
      html: `<div style="font-size:150px;font-weight:800;letter-spacing:-.05em;line-height:1;color:#fff;white-space:nowrap;text-shadow:0 2px 5px rgb(0 0 0/.4),0 6px 44px rgb(0 0 0/.6)">25%</div>`,
      id: "quarter",
      opacity: share,
      width: 400,
      x: x + now.pick(560, 40),
      y: y + now.pick(130, 560) + 24 * (1 - share),
    };

    return { layers: [...see(now, "pizza"), label, ...say(now, "slice")] };
  },
  name: "pizza2",
};

/** An object for a few beats, with its part of the sentence. */
export const object = (
  name: SubjectName,
  beats: number,
  word?: Word,
  shot: string = name,
): Shot => ({
  beats,
  draw: (now) => ({ layers: [...see(now, name), ...(word ? say(now, word) : [])] }),
  name: shot,
});
