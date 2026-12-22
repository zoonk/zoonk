import { readFileSync } from "node:fs";
import { join } from "node:path";
/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import {
  COLORS,
  type Color,
  ground,
  knock,
  photo,
  pose,
  put,
  torn,
  turn,
} from "../../../cutouts/paper.mts";
import { button, hand, question, socrates, talk } from "../../../cutouts/puppets.mts";
import { print } from "../../../cutouts/words.mts";
import { type Cut } from "../../../stage.mts";
import { after, buttonSize, say, shot } from "./scene.mts";

type Piled = {
  color: Color;
  name: string;
  tall: readonly number[];
  turn: number;
  wide: readonly number[];
};

const PILE: readonly Piled[] = [
  { color: "orange", name: "microscope", tall: [110, 730, 860], turn: -4, wide: [960, 70, 920] },
  { color: "blue", name: "horse", tall: [100, 700, 880], turn: -4, wide: [940, 40, 900] },
  { color: "yellow", name: "rocket", tall: [330, 680, 330], turn: 8, wide: [1230, 0, 340] },
  { color: "black", name: "moon", tall: [110, 720, 860], turn: 0, wide: [960, 70, 900] },
  { color: "orange", name: "globe", tall: [120, 690, 840], turn: -3, wide: [1000, 40, 830] },
  { color: "paper", name: "sphinx", tall: [-120, 780, 1320], turn: 2, wide: [560, 60, 1400] },
  { color: "blue", name: "cat", tall: [380, 680, 320], turn: -5, wide: [1250, 20, 310] },
  { color: "yellow", name: "astrolabe", tall: [140, 670, 800], turn: 9, wide: [1040, 20, 740] },
];

/** Where each one lands in the pile: x, y, width and turn. */
const HEAP: Record<Cut, readonly (readonly number[])[]> = {
  tall: [
    [30, 1000, 440, -14],
    [560, 1130, 560, 6],
    [790, 560, 250, 14],
    [-90, 800, 420, 0],
    [90, 1330, 620, -5],
    [330, 760, 760, 3],
    [440, 1010, 190, 5],
    [610, 1400, 440, 10],
  ],
  wide: [
    [900, 400, 430, -14],
    [1270, 430, 620, 5],
    [1640, 40, 230, 14],
    [900, 60, 430, 0],
    [990, 500, 560, -5],
    [1180, 110, 760, 3],
    [1300, 330, 180, 4],
    [1500, 600, 420, 10],
  ],
};

export const any = shot("any", 8, (now) => {
  const { beat, pick } = now;
  const t = say(now);
  const at = Math.floor(beat * 2 + 1e-6);
  const one = PILE[at];

  if (one) {
    const [x = 0, y = 0, width = 0] = pick(one.wide, one.tall);
    const ink = one.color === "yellow" || one.color === "paper" ? "black" : "white";

    return {
      camera: knock(beat % 0.5, [[0, 0.8]]),
      layers: [
        ...ground(now, one.color),
        ...photo(now, one.name, { rotate: one.turn, width, x, y }, { at: at / 2, loose: 1.5 }),
        ...print(now, t.any, {
          color: ink,
          fit: pick(850, 840),
          id: "line",
          on: [0, 0.5, 1],
          size: pick(210, 220),
          x: pick(80, 120),
          y: pick(610, 260),
        }),
      ],
    };
  }

  return {
    camera: knock(
      beat,
      [
        [4, 2],
        [4.5, 0.6],
        [5, 0.6],
      ],
      1,
    ),
    layers: [
      ...ground(now, "paper"),
      ...torn(now, {
        color: "blue",
        height: pick(1300, 1500),
        id: "back",
        rotate: pick(-3, 3),
        width: pick(1200, 1400),
        x: pick(1000, -160),
        y: pick(-110, 850),
      }),
      ...PILE.flatMap(({ name }, index) => {
        const [x = 0, y = 0, width = 0, rotate = 0] = pick(HEAP.wide, HEAP.tall)[index] ?? [];

        return photo(
          now,
          name,
          { rotate, width, x, y },
          {
            at: 4 + index / 12,
            from: [index % 2 ? 900 : -500, index % 3 ? 800 : -900],
            loose: 1.4,
          },
        );
      }),
      ...print(now, pick(t.anyTooWide, t.anyToo), {
        fit: pick(740, 840),
        id: "too",
        on: [4, 4.25, 4.5, 5],
        size: pick(220, 220),
        x: pick(88, 120),
        y: pick(270, 260),
      }),
    ],
  };
});

const icon = readFileSync(
  join(import.meta.dirname, "../../../../../../apps/main/src/app/icon.svg"),
  "utf8",
);

const [brain = "", bolt = ""] = [
  ...icon.matchAll(/<path d="(?<path>[^"]+)" fill="#(?:171717|fff)"/gu),
].map(({ groups }) => groups?.path ?? "");

const mark = (size: number) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 1024 1024"><path d="${brain}" fill="${COLORS.black}"/><path d="${bolt}" fill="${COLORS.yellow}"/></svg>`;

export const go = shot("go", 8, (now) => {
  const { beat, pick } = now;

  const at = pick(
    { size: buttonSize(now), width: 1340, x: 100, y: 540 },
    { size: buttonSize(now), width: 840, x: 120, y: 640 },
  );

  const tip = pick({ x: 1250, y: 610 }, { x: 900, y: 690 });
  // The finger drums on the button while it waits for you.
  const drumming = beat >= 2 && beat < 4;
  const tap = drumming ? pose(beat % 1, 0, [0, 0.6, 1, 0.7, 0, 0, 0, 0.5, 0.9, 0.3, 0]) : 0;
  const size = pick(92, 100);
  const spot = pick({ width: 210, x: 1060, y: 250 }, { width: 240, x: 70, y: 1150 });

  const ask = question(
    now,
    { ...spot, color: "blue", id: "ask", rotate: -10 },
    { at: 5, from: pick([300, 200], [350, 100]), loose: 2 },
  );

  return {
    camera: knock(
      beat,
      [
        [0.3, 1],
        [0.75, 0.8],
        [4.25, 0.7],
      ],
      0.5,
    ),
    layers: [
      ...turn(now, "yellow", after(any), "bottom"),
      ...print(now, say(now).go, {
        fit: pick(920, 650),
        id: "line",
        on: [0.5, 1],
        size: pick(330, 260),
        x: pick(84, 120),
        y: pick(100, 270),
      }),
      ...button(now, say(now).build, at, drumming && tap < 0.2 ? 0.35 : 0, {
        at: 0.3,
        from: [0, 800],
      }),
      ...put(
        now,
        {
          html: `<div style="display:flex;gap:${size * 0.24}px;align-items:center;font-size:${size}px;font-weight:760;letter-spacing:-.05em;color:${COLORS.black}">${mark(size * 1.2)}zoonk.com</div>`,
          id: "address",
          width: 900,
          x: pick(110, 120),
          y: pick(860, 910),
        },
        { at: 0.75, loose: 0.3 },
      ).map((layer) => ({ ...layer, shadow: 0 })),
      ...hand(now, { x: tip.x, y: tip.y - tap * 60 }, pick(1240, 1150), pick(-24, -70) + tap * 7, {
        at: 1.25,
        from: pick([1100, -500], [500, -1300]),
        out: { at: 4, to: pick([1300, -700], [600, -1500]) },
      }),
      ...socrates(
        now,
        pick({ width: 640, x: 1262, y: 290 }, { width: 900, x: 170, y: 1090 }),
        talk(beat, now.lang === "en" ? [5, 5.4] : [5, 5.35, 5.6]),
        { at: 4.25, from: [0, 1000] },
      ),
      ...ask,
    ],
  };
});

export const cover = shot("cover", 1, (now) => {
  const { pick } = now;
  const face = pick({ width: 960, x: 940, y: -10 }, { width: 980, x: 60, y: 800 });

  return {
    layers: [
      ...ground(now, "blue"),
      ...torn(now, {
        color: "paper",
        height: 1400,
        id: "back",
        rotate: pick(4, -3),
        width: pick(1000, 1400),
        x: pick(1130, -160),
        y: pick(-140, 1010),
      }),
      ...socrates({ ...now, beat: 0.5 + 1 / 12 }, face, 1, {}),
      ...print({ ...now, beat: 9 }, say(now).askWide, {
        color: "white",
        fit: pick(860, 900),
        id: "line",
        on: 0,
        size: pick(214, 200),
        x: pick(80, 70),
        y: pick(240, 250),
      }),
    ],
  };
});
