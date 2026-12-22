/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import {
  type Color,
  type Move,
  ground,
  knock,
  photo,
  screen,
  torn,
} from "../../../cutouts/paper.mts";
import { mouth, question, socrates, talk } from "../../../cutouts/puppets.mts";
import { print } from "../../../cutouts/words.mts";
import { say, shot, split } from "./scene.mts";

const scraps = [
  { at: 1.5, color: "yellow", tall: [90, 860, 190], turn: -14, wide: [690, 470, 220] },
  { at: 2, color: "orange", tall: [770, 800, 230], turn: 11, wide: [420, 560, 270] },
  { at: 2.5, color: "white", tall: [90, 1190, 220], turn: 9, wide: [1660, 110, 200] },
  { at: 3, color: "yellow", tall: [800, 1130, 210], turn: -8, wide: [1690, 600, 240] },
  { at: 3.25, color: "orange", tall: [60, 1500, 240], turn: 17, wide: [120, 700, 230] },
  { at: 3.5, color: "white", tall: [790, 1480, 250], turn: -16, wide: [930, 800, 230] },
] as const satisfies readonly {
  at: number;
  color: Color;
  tall: readonly number[];
  turn: number;
  wide: readonly number[];
}[];

/** The beats his jaw opens on: his words, then a gasp at the answer. */
const SPOKEN = {
  en: [0.25, 0.65, 1.35, 1.75, 2.35, 2.75, 3.15, 4],
  pt: [0.5, 1, 1.45, 1.9, 2.35, 2.75, 4],
} as const;

export const opening = shot("socrates", 8, (now) => {
  const { beat, pick } = now;
  const t = say(now);
  const face = pick({ width: 860, x: 960, y: 40 }, { width: 1020, x: 40, y: 660 });
  const second = beat >= 4;
  const jaw = talk(beat, SPOKEN[now.lang]);

  const questions = scraps.flatMap(({ at, color, tall, turn: rotate, wide }, index) => {
    const [x = 0, y = 0, width = 0] = pick<readonly number[]>(wide, tall);
    const mark = face.x + face.width * 0.4;

    const fly: Move = {
      at,
      from: [mark - x, face.y + face.width * 0.45 - y],
      loose: 2,
      out: { at: 4, to: [x < mark ? -900 : 900, -400] },
    };

    const id = `q${index}`;

    return question(now, { color, id, rotate, width, x, y }, fly);
  });

  return {
    camera: knock(
      beat,
      [
        [0, 0.7],
        [4, 1.5],
      ],
      1,
    ),
    layers: [
      ...ground(now, second ? "orange" : "blue"),
      ...torn(now, {
        color: "paper",
        height: pick(1300, 1300),
        id: "back",
        rotate: pick(3, -3),
        width: pick(1000, 1400),
        x: pick(1150, -160),
        y: pick(-110, 960),
      }),
      ...questions.slice(0, 3),
      ...socrates(now, face, jaw, { loose: 0.6 }),
      ...questions.slice(3),
      ...print(now, t.socrates, {
        color: "white",
        fit: pick(1010, 840),
        id: "line",
        on: [0.5, 1, 1.5, 1.75],
        out: { at: 4, to: [0, 0] },
        size: pick(178, 158),
        x: pick(96, 120),
        y: pick(130, 290),
      }),
      ...print(now, pick(split(t.socratesToo), t.socratesToo), {
        color: "white",
        fit: pick(760, 840),
        id: "too",
        on: [4, 4.5, 5],
        size: pick(230, 230),
        x: pick(84, 120),
        y: pick(300, 300),
      }),
    ],
  };
});

type Goal = {
  color: Color;
  ink: Color;
  photo: string;
  tall: readonly number[];
  turn: number;
  wide: readonly number[];
};

const GOALS: Record<string, Goal> = {
  briefcase: {
    color: "yellow",
    ink: "black",
    photo: "briefcase",
    tall: [90, 880, 900],
    turn: -5,
    wide: [960, 60, 880],
  },
  hole: {
    color: "black",
    ink: "white",
    photo: "blackhole",
    tall: [80, 850, 920],
    turn: 0,
    wide: [960, -60, 940],
  },
  mouth: {
    color: "orange",
    ink: "white",
    photo: "mouth",
    tall: [90, 930, 900],
    turn: -4,
    wide: [930, 120, 940],
  },
  owl: {
    color: "paper",
    ink: "black",
    photo: "owl",
    tall: [120, 860, 840],
    turn: 6,
    wide: [1030, 10, 820],
  },
};

const ORDER = {
  en: ["owl", "briefcase", "hole", "mouth"],
  pt: ["mouth", "briefcase", "hole", "owl"],
} as const;

const goal = (index: number) =>
  shot(`goal${index}`, 3, (now) => {
    const { beat, pick } = now;
    const wish = GOALS[ORDER[now.lang][index] ?? "owl"];

    if (!wish) {
      throw new Error("No goal to show");
    }

    const [x = 0, y = 0, width = 0] = pick(wish.wide, wish.tall);
    const spin = wish.photo === "blackhole" ? Math.floor(beat * 6) * 7 : 0;
    const slap: Move = { at: 0.08, loose: 1.4 };

    const thing =
      wish.photo === "mouth"
        ? mouth(now, { rotate: wish.turn, width, x, y }, talk(beat, [0.5, 0.9, 1.3, 1.6]), slap)
        : photo(now, wish.photo, { rotate: wish.turn + spin, width, x, y }, slap);

    const card = pick({ width: 1330, x: 84, y: 740 }, { width: 860, x: 110, y: 590 });

    return {
      camera: knock(beat, [[0.08, 0.7]], index % 2 ? -2.2 : 2.2),
      layers: [
        ...ground(now, wish.color),
        ...thing,
        ...print(now, pick(say(now).askWide, say(now).ask), {
          color: wish.ink,
          fit: pick(800, 840),
          id: "ask",
          on: index === 0 ? 0 : [-1],
          size: pick(168, 142),
          x: pick(88, 120),
          y: pick(110, 280),
        }),
        ...screen(
          now,
          `goal-${index}`,
          { ...card, crop: 0.215, id: "card", rotate: index % 2 ? 2 : -2, zoom: 1.12 },
          { at: 0.25, from: pick([-900, 260], [0, 900]) },
        ),
      ],
    };
  });

export const lastGoal = goal(3);
export const goals = [goal(0), goal(1), goal(2), lastGoal];
