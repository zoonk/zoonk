/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
/** The first cup and the last orange slide apart into the two o's of the name. */
import { RADIUS, center, disc, ease, glide, photo, sunlight } from "../../../full-circle/table.mts";
import { type Layer, type Moment, type Shot } from "../../../stage.mts";
import { WORDS } from "../words.mts";
import { seconds } from "./scene.mts";

/** Geist at weight 800, measured from the font, in parts of the letters' size. */
const TIGHT = -0.045;
const RING = { center: 0.3165, radius: 0.282, up: 0.269 };
const BASELINE = 0.855;

/** Where each letter of the name starts, after the ones before it. */
const FIRST = 0.5978 + TIGHT;
const SECOND = FIRST + 0.633 + TIGHT;

const LETTERS = [
  { at: 1.5, from: -1, start: 0, text: "z" },
  { at: 1.5, from: 1, start: SECOND + 0.633 + TIGHT, text: "n" },
  { at: 1.75, from: 1, start: SECOND + 0.633 + 0.621 + TIGHT * 2, text: "k" },
] as const;

const WIDTH = SECOND + 0.633 + 0.621 + 0.666 + TIGHT * 2;

const place = (now: Moment) => {
  const size = now.pick(520, 284);
  return { left: (now.width - WIDTH * size) / 2, line: now.pick(620, 800), size };
};

function letter(now: Moment, { at, from, start, text }: (typeof LETTERS)[number]): Layer[] {
  const { left, line, size } = place(now);
  const share = ease(now.beat, at, at + 1);

  return now.beat < at
    ? []
    : [
        {
          html: `<div style="font-size:${size}px;font-weight:800;line-height:1;color:#fff;text-shadow:${size * 0.02}px ${size * 0.03}px ${size * 0.03}px rgb(0 0 0/.45)">${text}</div>`,
          id: `letter-${text}`,
          opacity: Math.min(1, share * 2),
          width: size,
          x: left + start * size + from * 160 * (1 - share),
          y: line - BASELINE * size,
        },
      ];
}

function ring(now: Moment, name: "coffee" | "orange", start: number): Layer[] {
  const { left, line, size } = place(now);
  const middle = center(now);
  const share = glide(now.beat, 0.25, 1.75);
  const end = { x: left + (start + RING.center) * size, y: line - RING.up * size };
  const shift = { x: (end.x - middle.x) * share, y: (end.y - middle.y) * share };
  const scale = ((RING.radius * size) / RADIUS) ** share;
  const radius = RADIUS * scale;
  const drop = radius * 0.12;

  return [
    {
      height: radius * 2,
      html: `<div style="width:100%;height:100%;border-radius:50%;background:rgb(0 0 0/.6);filter:blur(${Math.round(radius * 0.05)}px)"></div>`,
      id: `shade-${name}`,
      width: radius * 2,
      x: middle.x + shift.x - radius + drop,
      y: middle.y + shift.y - radius + drop * 0.8,
    },
    // The slice isn't quite round, so it is drawn a touch smaller than the cup's rim.
    disc(now, name, {
      reach: name === "coffee" ? 0.997 : 0.985,
      scale,
      shift,
      turn: name === "orange" ? 24 * share + now.beat * 3 : 0,
    }),
  ];
}

type Line = { at: number; id: string; size: number; text: string; y: number };

/** A line under the name, in the middle. */
const under = (now: Moment, { at, id, size, text, y }: Line): Layer[] =>
  now.beat < at
    ? []
    : [
        {
          html: `<div style="text-align:center;font-size:${size}px;font-weight:700;letter-spacing:-.04em;line-height:1;color:#fff;white-space:nowrap;text-shadow:0 2px 5px rgb(0 0 0/.5),0 4px 30px rgb(0 0 0/.6)">${text}</div>`,
          id,
          opacity: ease(now.beat, at, at + 0.6),
          width: now.width,
          x: 0,
          y,
        },
      ];

export const ending: Shot = {
  beats: 10,
  draw: (now) => {
    const { address, ask } = WORDS[now.lang];
    const { line } = place(now);

    return {
      layers: [
        photo(now, "wood"),
        ...ring(now, "orange", SECOND),
        ...ring(now, "coffee", FIRST),
        ...LETTERS.flatMap((one) => letter(now, one)),
        ...sunlight(now, seconds(now.beat)),
        ...under(now, {
          at: 3,
          id: "ask",
          size: now.pick(84, 68),
          text: ask,
          y: line + now.pick(90, 80),
        }),
        ...under(now, {
          at: 4,
          id: "address",
          size: now.pick(72, 66),
          text: address,
          y: line + now.pick(210, 180),
        }),
      ],
    };
  },
  name: "ending",
};
