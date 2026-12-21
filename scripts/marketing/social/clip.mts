/* oxlint-disable no-magic-numbers -- A timeline in seconds, and art direction in design units. */
/* oxlint-disable no-await-in-loop -- Each page draws its own run of frames in order. */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { type Browser } from "@playwright/test";
import { settleTitle } from "../store/composition.mts";
import { type Beat, type Timeline, type Track, looksAt } from "./clip-motion.mts";
import { STORY } from "./lesson-steps.mts";
import { type Lang } from "./pieces.mts";
import { SCENES } from "./scenes.mts";
import { type Format, kit, sheet, title } from "./sheet.mts";
import { pixels } from "./stills.mts";

const run = promisify(execFile);
const FPS = 60;
const PARALLEL = 5;

/** From a wide picture's 1600 px to the 1920 px a video plays at. */
const FULL_HD = 1.2;
const LESSON_WORDS = { en: ["Learn", "by doing."], pt: ["Aprenda", "na prática."] } as const;

/** Where each part rests, per shape. A Reel's own buttons and caption cover a 9:16 frame's edges, so its words stay inside them. */
const LAYOUT = {
  "16x9": {
    left: 306,
    lesson: { width: 296, x: 322, y: 18 },
    title: { size: 43, width: 290, x: 32, y: 34 },
    top: -148,
    verdict: { width: 310, x: 315, y: 262 },
  },
  "4x5": {
    left: 0,
    lesson: { width: 320, x: 40, y: 148 },
    title: { size: 44, width: 346, x: 27, y: 27 },
    top: 0,
    verdict: { width: 347, x: 27, y: 407 },
  },
  "9x16": {
    left: 8,
    lesson: { width: 250, x: 76, y: 196 },
    title: { size: 44, width: 309, x: 46, y: 104 },
    top: 80,
    verdict: { width: 270, x: 66, y: 392 },
  },
} as const satisfies Record<Format, object>;

function beats(lang: Lang) {
  const { answers, goal } = STORY[lang];
  const typing = 0.5;
  const typed = typing + goal.length * 0.075;
  const lesson = typed + 0.55;
  const answering = lesson + 1;
  const pace = answers.length > 1 ? 0.24 : 0.6;
  const checked = answering + answers.length * pace + 0.45;
  const plan = checked + 1.75;
  const end = plan + 2.9;

  return { answering, checked, end, finish: end + 2.1, lesson, pace, plan, typed, typing };
}

const spot = (x: number, y: number, size: number) => ({ size, x, y });

const shown = (id: string, count: number, when: (index: number) => number) =>
  Array.from({ length: count }, (_, index) => ({ at: when(index), id: `${id}-${index}` }));

function timeline(lang: Lang, format: Format): Timeline {
  const { answers, goal } = STORY[lang];
  const at = beats(lang);
  const { left, top } = LAYOUT[format];
  const wide = format === "16x9";
  const away = 760;
  // Beside the wide shape's headline, a card that left sideways would cross it.
  const aside = wide ? { y: away } : { x: -away };

  const tracks: Track[] = [
    { from: { y: 0 }, id: "goal", leave: { at: at.lesson, y: -away }, start: 0 },
    {
      from: { y: away },
      id: "lesson",
      leave: { at: at.plan, ...aside },
      start: at.lesson,
      turn: -1,
    },
    {
      from: { y: 260 },
      id: "verdict",
      leave: { at: at.plan, ...aside },
      start: at.checked,
      turn: 1,
    },
    {
      from: { turn: -60, x: -260 },
      id: "tool-1",
      leave: { at: at.end, y: away },
      start: at.plan + 0.25,
      turn: -12,
    },
    {
      from: { turn: 40, y: -260 },
      id: "tool-2",
      leave: { at: at.end, y: away },
      start: at.plan + 0.33,
      turn: 6,
    },
    {
      from: { turn: 60, x: 260 },
      id: "tool-3",
      leave: { at: at.end, y: away },
      start: at.plan + 0.41,
      turn: -7,
    },
    { from: { y: -260 }, id: "final-goal", leave: { at: at.end, y: away }, start: at.plan + 0.1 },
    { from: { turn: 6, y: away }, id: "plan", leave: { at: at.end, y: away }, start: at.plan },
  ];

  const corner = wide ? spot(90, 160, 1.1) : spot(left + 246, top + 324, 1);
  const peek = wide ? corner : spot(left + 238, top + 14, 0.86);
  const center = wide ? spot(236, 146, 1.3) : spot(116, top + 236, 1.6);

  const zu: Beat[] = [
    { at: 0, pose: "think", ...corner },
    { at: at.lesson, pose: "wow", ...peek },
    { at: at.answering + 0.2, pose: "think", ...peek },
    { at: at.checked, hop: true, pose: "cheer", ...peek },
    { at: at.plan, front: true, pose: "wow", ...corner },
    { at: at.plan + 1, front: true, hop: true, pose: "cheer", ...corner },
    { at: at.end, front: true, hop: true, pose: "cheer", ...center },
  ];

  return {
    finish: at.finish,
    steps: [
      shown("goal", goal.length + 1, (index) => (index ? at.typing + index * 0.075 : 0)),
      shown("lesson", answers.length + 2, (index) => {
        if (index > answers.length) {
          return at.checked;
        }

        return index ? at.answering + index * at.pace : 0;
      }),
    ],
    titles: [
      { at: 0, id: "title-1" },
      { at: at.lesson, id: "title-2" },
      { at: at.plan, id: "title-3" },
      { at: at.end, id: "title-4" },
    ],
    tracks,
    zu,
  };
}

function draw(lang: Lang, format: Format, source: string) {
  const { answers, goal } = STORY[lang];
  const { left, lesson, title: heading, top, verdict } = LAYOUT[format];
  const { shot, art, zu } = kit(source, lang);
  const { ground, words: lines } = SCENES.plan;
  const wide = format === "16x9";

  const stack = (
    id: string,
    count: number,
    place: { cut?: number; width: number; x: number; y: number },
  ) =>
    Array.from({ length: count }, (_, index) =>
      shot(`clip/${id}-${index}`, { ...place, id: `${id}-${index}` }),
    ).join("");

  const words = (index: number, rows: readonly [string, string], size: number = heading.size) =>
    `<section id="title-${index}" style="position:relative;z-index:5">${title(ground, rows, { ...heading, size })}</section>`;

  const rows = lines[lang];
  const goalPlace = { cut: 59, width: wide ? 300 : 347, x: left + (wide ? 16 : 27) };

  const body = [
    words(1, [rows[0], ""]),
    words(2, LESSON_WORDS[lang]),
    words(3, rows),
    words(4, ["zoonk.com", ""], 66),
    ...(wide
      ? [
          art("geometryBoard", { id: "tool-1", width: 118, x: -40, y: 236 }),
          art("numberLine", { id: "tool-2", width: 150, x: 200, y: 268 }),
          art("balance", { id: "tool-3", width: 159, x: 540, y: 4 }),
        ]
      : [
          art("geometryBoard", { id: "tool-1", width: 141, x: -33, y: top + 124 }),
          art("numberLine", { id: "tool-2", width: 144, x: 115, y: top + 130 }),
          art("balance", { id: "tool-3", width: 159, x: 270, y: top + 127 }),
        ]),
    `<section id="goal">${stack("goal", goal.length + 1, { ...goalPlace, y: top + (wide ? 280 : 188) })}</section>`,
    zu("think", { id: "zu-think", width: 167, x: 0, y: 0 }),
    zu("wow", { id: "zu-wow", width: 167, x: 0, y: 0 }),
    zu("cheer", { id: "zu-cheer", width: 167, x: 0, y: 0 }),
    `<section id="lesson">${stack("lesson", answers.length + 2, lesson)}</section>`,
    shot("clip/verdict", { ...verdict, cut: 90, id: "verdict", tint: "#e6effc" }),
    shot(`clip/goal-${goal.length}`, { ...goalPlace, id: "final-goal", y: top + 188 }),
    shot("clip/plan", {
      id: "plan",
      width: wide ? 284 : 311,
      x: left + (wide ? 24 : 27),
      y: top + 261,
    }),
  ].join("");

  return sheet({ body, format, ground, lang });
}

async function encode(frames: string, file: string) {
  await run("ffmpeg", [
    ..."-y -loglevel error -framerate".split(" "),
    String(FPS),
    "-i",
    join(frames, "%05d.jpg"),
    "-vf",
    "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709",
    ..."-c:v libx264 -preset slow -crf 15 -profile:v high -movflags +faststart".split(" "),
    file,
  ]);
}

async function saveCut({
  browser,
  format,
  lang,
  out,
  source,
}: {
  browser: Browser;
  format: Format;
  lang: Lang;
  out: string;
  source: string;
}) {
  const frames = await mkdtemp(join(tmpdir(), "zoonk-clip-"));
  const html = draw(lang, format, source);
  const plan = timeline(lang, format);
  const total = Math.round(plan.finish * FPS);

  async function work(_: unknown, first: number) {
    const page = await browser.newPage({
      deviceScaleFactor: format === "16x9" ? FULL_HD : 1,
      viewport: pixels(format),
    });

    await page.setContent(html);
    await settleTitle(page);

    for (let i = first; i < total; i += PARALLEL) {
      await page.evaluate(
        (looks) => {
          for (const { id, style } of looks) {
            Object.assign(document.querySelector<HTMLElement>(`#${id}`)?.style ?? {}, style);
          }
        },
        looksAt(plan, i / FPS),
      );

      const image = await page.screenshot({ quality: 96, type: "jpeg" });
      await writeFile(join(frames, `${String(i).padStart(5, "0")}.jpg`), image);
    }

    await page.close();
  }

  try {
    await Promise.all(Array.from({ length: PARALLEL }, work));
    await encode(frames, join(out, `goal-to-plan-${format}.mp4`));
  } finally {
    await rm(frames, { force: true, recursive: true });
  }
}

/** The silent clip, one cut per shape: a goal typed, a lesson answered, the plan that follows. */
export async function saveClip(where: {
  browser: Browser;
  lang: Lang;
  out: string;
  source: string;
}) {
  await mkdir(where.out, { recursive: true });

  for (const format of ["16x9", "4x5", "9x16"] as const) {
    await saveCut({ ...where, format });
  }
}
