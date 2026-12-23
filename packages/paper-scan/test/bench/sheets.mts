import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { drawSheet } from "@zoonk/paper-scan/draw-sheet";
import {
  type Bubble,
  type Paper,
  type SheetPage,
  type SheetQuestion,
  layoutSheet,
} from "@zoonk/paper-scan/layout-sheet";
import sharp from "sharp";
import { runBlender } from "./blender.mts";
import { coffee, eraser, pencil } from "./pencil.mts";
import { makePosters } from "./posters.mts";
import { type Random, seededRandom } from "./random.mts";
import { toSvg } from "./to-svg.mts";

const PIXELS_PER_MM = 13;

type MarkKind = "blank" | "clear" | "corrected" | "erased" | "two";

export type SheetTruth = {
  code: { page: number; student: number; test: number; version: number };
  marks: { answer: number | null; kind: MarkKind; number: number }[];
  name: string;
  paper: Paper;
  /** Things worth telling apart when a sheet reads badly. */
  notes: Record<string, number | string>;
  questions: SheetQuestion[];
};

export async function renderSheets({ out, seeds }: { out: string; seeds: number[] }) {
  const textures = join(out, "textures");
  mkdirSync(textures, { recursive: true });
  await makePosters(textures);
  const missing = seeds.filter((seed) => !existsSync(join(out, `${nameOf(seed)}.jpg`)));
  const shots = await Promise.all(missing.map((seed) => planSheet({ out, seed, textures })));
  const workers = Math.min(2, shots.length);

  await Promise.all(
    Array.from({ length: workers }, (_, worker) => {
      const plan = join(out, `plan-${seeds[0]}-${worker}.json`);

      writeFileSync(
        plan,
        JSON.stringify({
          out,
          shots: shots.filter((_shot, i) => i % workers === worker),
          textures,
        }),
      );

      return runBlender({ plan, script: "sheet.py" });
    }),
  );
}

function nameOf(seed: number) {
  return `sheet-${String(seed).padStart(4, "0")}`;
}

async function planSheet({ out, seed, textures }: { out: string; seed: number; textures: string }) {
  const random = seededRandom(seed);
  const paper = random.pick<Paper>(["a4", "letter"]);
  const questions = planQuestions(random);
  const [page] = layoutSheet({ paper, questions });
  const name = nameOf(seed);

  const code = {
    page: 1,
    student: Math.floor(random.between(0, 2 ** 24)),
    test: Math.floor(random.between(0, 2 ** 48)),
    version: Math.floor(random.between(0, 6)),
  };

  const hand = {
    press: random.chance(0.2) ? random.between(0.14, 0.3) : random.between(0.4, 0.95),
    style: random.pick([
      "fill",
      "fill",
      "fill",
      "fill",
      "fill",
      "sloppy",
      "sloppy",
      "cross",
      "tick",
    ]),
  } as const;

  const oddRow = Math.floor(random.between(0, page!.bubbles.length));

  const oddKind = random.pick<MarkKind | null>([
    "erased",
    "two",
    null,
    null,
    null,
    null,
    null,
    null,
  ]);

  const marks = page!.bubbles.map(({ bubbles, number }, row) =>
    planMark({
      bubbles,
      hand,
      kind: row === oddRow && oddKind ? oddKind : pickKind(random),
      number,
      random,
    }),
  );

  const stain = random.chance(0.05);

  const extra = [
    ...marks.map((mark) => mark.svg),
    writing(page!, random),
    stain ? coffee(page!, random) : "",
  ];

  const texture = join(textures, `${name}.png`);

  await sharp(
    Buffer.from(
      toSvg(drawSheet({ code, page: page! }), {
        extra: extra.join(""),
        paper: "#efeeea",
        pixelsPerMm: PIXELS_PER_MM,
      }),
    ),
  )
    .png({ compressionLevel: 3 })
    .toFile(texture);

  const folds = random.chance(0.4)
    ? [
        {
          across: random.chance(0.5),
          at: random.pick([0.5, 0.33, 0.66]),
          height: random.between(0.002, 0.009),
          reach: random.between(0.15, 0.4),
        },
      ]
    : [];

  const thumb = random.chance(0.35)
    ? {
        along: random.between(-0.2, 0.2),
        reach: random.between(0, 0.012),
        side: random.pick([-1, 1]),
      }
    : null;

  const truth: SheetTruth = {
    code,
    marks: marks.map(({ answer, kind, number }) => ({ answer, kind, number })),
    name,
    notes: {
      folds: folds.length,
      press: Number(hand.press.toFixed(2)),
      stain: Number(stain),
      style: hand.style,
    },
    paper,
    questions,
  };

  writeFileSync(join(out, `${name}.json`), JSON.stringify(truth));

  return {
    camera: planCamera(random),
    curl: { left: random.between(0, 0.02), top: random.between(0, 0.02) },
    desk: random.pick(["wood.png", "wood.png", "plaid.png", "checker.png"]),
    fill: random.between(0.05, 0.25),
    folds,
    lamps: [
      {
        at: [random.between(-1.2, 1.2), random.between(-0.8, 1.2), random.between(1, 2)],
        /** How bright white paper gets, before the camera sets its exposure. */
        light: random.between(0.3, 0.7),
        size: random.between(0.1, 0.8),
      },
    ],
    name,
    paper: page,
    seed,
    shadow: random.chance(0.5)
      ? [random.between(-0.15, 0.2), random.between(-0.2, 0.2), 0.42]
      : null,
    texture,
    thumb,
    wrinkle: random.chance(0.3) ? random.between(0, 0.004) : 0,
  };
}

function planQuestions(random: Random): SheetQuestion[] {
  const count = random.pick([10, 20, 30, 45, 60]);
  const choices = random.pick([2, 3, 4, 4, 4, 5, 5, 6]);
  const boxes = count <= 20 && random.chance(0.4) ? 2 : 0;

  return [
    ...Array.from({ length: count }, (_, i) => ({ choices, number: i + 1 })),
    ...Array.from({ length: boxes }, (_, i) => ({ boxHeight: 26, number: count + i + 1 })),
  ];
}

/** From above with a tilt, sometimes upside down or sideways. */
function planCamera(random: Random) {
  const height = random.between(0.35, 0.42);
  const degree = Math.PI / 180;
  const lean = random.chance(0.7) ? 0.06 : 0.14;

  return {
    aim: [random.between(-0.01, 0.01), random.between(-0.01, 0.01), 0],
    at: [random.normal() * lean * 0.5, -Math.abs(random.normal()) * lean, height],
    turn: (random.chance(0.12) ? 180 : 0) * degree + random.normal() * 5 * degree,
  };
}

function planMark({
  bubbles,
  hand,
  kind,
  number,
  random,
}: {
  bubbles: Bubble[];
  hand: { press: number; style: string };
  kind: MarkKind;
  number: number;
  random: Random;
}): { answer: number | null; kind: MarkKind; number: number; svg: string } {
  const choice = Math.floor(random.between(0, bubbles.length));
  const other = (choice + 1 + Math.floor(random.between(0, bubbles.length - 1))) % bubbles.length;
  const main = pencil({ bubble: bubbles[choice]!, hand, random });

  const rubbedOut = () => eraser({ bubble: bubbles[other]!, hand, random });

  const marks: Record<MarkKind, () => { answer: number | null; svg: string }> = {
    blank: () => ({ answer: null, svg: "" }),
    clear: () => ({ answer: choice, svg: main }),
    corrected: () => ({ answer: choice, svg: main + rubbedOut() }),
    erased: () => ({ answer: null, svg: rubbedOut() }),
    two: () => ({ answer: null, svg: main + pencil({ bubble: bubbles[other]!, hand, random }) }),
  };

  return { ...marks[kind](), kind, number };
}

function pickKind(random: Random): MarkKind {
  const share = random.between(0, 1);

  if (share < 0.03) {
    return "blank";
  }

  return share < 0.07 ? "corrected" : "clear";
}

function writing(page: SheetPage, random: Random) {
  const { header } = page;

  const words = [
    "A box holds 12 pencils.",
    "because 3 of 4 is 75%",
    "x = 7, so y = 21",
    "I counted twice",
  ];

  return [
    `<text x="${header.x}" y="${header.y + 6}" font-family="Helvetica" font-weight="700" font-size="5">Rosa Lindqvist</text>`,
    `<text x="${header.x}" y="${header.y + 13}" font-family="Helvetica" font-size="4">6A, fractions</text>`,
    ...page.written.map(
      ({ box }) =>
        `<text x="${box.x + 5}" y="${box.y + 13}" font-family="Bradley Hand, cursive" font-size="8" fill="#334">${random.pick(words)}</text>`,
    ),
  ].join("");
}
