/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** What stands over the map: the goal, the plan and every line. */
/** The box where a goal is typed, with the app's button under it, both over the map. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Layer, type Moment } from "../../stage.mts";
import { type View, project, ramp } from "../../start-anywhere/camera.mts";
import { words } from "../../start-anywhere/lens.mts";
import { CREAM, INK, IVORY } from "../../start-anywhere/sky.mts";
import { BEATS } from "./beats.mts";
import { CARD, DOT, ORDER, PRESS, STOP, cutOf } from "./frame.mts";
import { GOAL, typed } from "./learner.mts";
import { LESSONS } from "./lessons.mts";
import { LINES } from "./words.mts";

export function goal(now: Moment): Layer[] {
  const { asset, beat, lang, pick } = now;

  const shown =
    ramp(beat, BEATS.goal, BEATS.goal + 0.7) *
    (1 - ramp(beat, BEATS.build + 0.35, BEATS.build + 0.95));

  if (shown <= 0) {
    return [];
  }

  const cut = cutOf(now);
  const { width, y: top } = GOAL[cut];
  const down = Math.exp(-(((beat - BEATS.build - 0.05) / 0.14) ** 2));
  const lift = (1 - shown) * 60;
  const wide = pick(560, 640);

  return [
    ...words(now, LINES[lang].goal, {
      align: "center",
      color: CREAM,
      id: "ask",
      on: BEATS.goal + 0.1,
      out: BEATS.build + 0.1,
      size: pick(104, 68),
      x: now.width / 2,
      y: top - pick(170, 130),
    }),
    {
      html: `<div style="border-radius:${width * 0.042}px;overflow:hidden"><img src="${asset(`goal-${typed(now)}`)}"></div>`,
      id: "goal",
      opacity: shown,
      shadow: 26,
      width,
      x: (now.width - width) / 2,
      y: top + lift,
    },
    {
      html: `<div style="height:${pick(108, 112)}px;border-radius:${pick(28, 30)}px;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:600;letter-spacing:-.02em;font-size:${pick(46, 48)}px">${LINES[lang].build}</div>`,
      id: "build",
      opacity: shown,
      scale: 1 - down * 0.05,
      shadow: 20,
      width: wide,
      x: PRESS[cut].x - wide / 2,
      y: PRESS[cut].y - 54 + lift * 1.4,
    },
  ];
}

/** The plan as the app shows it, next to the path it stands for. */
export function plan(now: Moment): Layer[] {
  const { asset, beat, lang, pick } = now;

  const shown =
    ramp(beat, BEATS.plan, BEATS.plan + 1) * (1 - ramp(beat, BEATS.start + 0.3, BEATS.start + 1));

  if (shown <= 0) {
    return [];
  }

  const { top, width, x, y } = CARD[cutOf(now)];
  const size = width / 360;
  const down = Math.exp(-(((beat - BEATS.start - 0.05) / 0.14) ** 2));
  const lift = (1 - shown) * 220 - Math.sin(beat * 0.8) * 4;

  return [
    ...words(now, pick(LINES[lang].plan.wide, LINES[lang].plan.tall), {
      color: CREAM,
      id: "plan-line",
      on: BEATS.plan + 0.4,
      out: BEATS.start + 0.2,
      size: pick(118, 80),
      x: pick(110, 340),
      y: pick(110, 262),
    }),
    {
      height: (497 - top) * size,
      html: `<div style="height:${(497 - top) * size}px;border-radius:${22 * size}px;background:#fff"></div>`,
      id: "card",
      opacity: shown,
      shadow: 30,
      width,
      x,
      y: y + lift,
    },
    {
      html: `<div style="overflow:hidden;border-radius:${18 * size}px"><img src="${asset("plan")}" style="margin-top:${-top * size}px"></div>`,
      id: "plan",
      opacity: shown,
      width: width - 12,
      x: x + 6,
      y: y + 6 + lift,
    },
    {
      html: `<img src="${asset("start")}">`,
      id: "start",
      opacity: shown,
      scale: 1 - down * 0.05,
      width: 328 * size,
      x: x + 16 * size,
      y: y + (431 - top) * size + lift,
    },
  ];
}

/** What each lesson is for, beside its window. */
export function captions(now: Moment): Layer[] {
  const { lang, pick } = now;
  const cut = cutOf(now);

  return ORDER.flatMap((name) => {
    const { close, open } = LESSONS[name];
    const text = LINES[lang][name];

    return words(now, cut === "tall" ? text.replaceAll("\n", " ") : text, {
      align: pick("left", "center"),
      color: INK,
      id: `say-${name}`,
      on: open + 0.7,
      out: close - 0.3,
      size: pick(lang === "en" ? 100 : 96, Math.min(80, 1700 / text.length)),
      x: pick(60, 540),
      y: pick(540 - text.split("\n").length * 56, 264),
    });
  });
}

/** The last line, with the whole sky for its full stop. */
export function ending(now: Moment): Layer[] {
  const { lang, pick } = now;
  const cut = cutOf(now);
  const stop = STOP[cut][lang];
  const text = LINES[lang].end[cut];
  const size = pick(lang === "en" ? 190 : 170, lang === "en" ? 176 : 120);
  const rows = text.split("\n").length;

  return [
    ...words(now, text, {
      align: "right",
      color: INK,
      id: "end",
      on: BEATS.end - 0.3,
      size,
      x: stop.x - size * 0.13,
      // The dot sits on the last line's baseline.
      y: stop.y + size * 0.1 - size * (rows * 1.02 - 0.18),
    }),
    ...words(now, "zoonk.com", {
      align: "center",
      color: INK,
      id: "address",
      on: BEATS.end + 0.4,
      size: pick(72, 76),
      x: now.width / 2 + pick(44, 46),
      y: stop.y + pick(150, 170),
    }),
  ];
}

const icon = readFileSync(
  join(import.meta.dirname, "../../../../../apps/main/src/app/icon.svg"),
  "utf8",
);

const [brain = "", bolt = ""] = [
  ...icon.matchAll(/<path d="(?<path>[^"]+)" fill="#(?:171717|fff)"/gu),
].map(({ groups }) => groups?.path ?? "");

/** The logo, next to the address. */
export function mark(now: Moment) {
  const { beat, lang, pick } = now;
  const stop = STOP[cutOf(now)][lang];
  const size = pick(74, 78);

  return `<g opacity="${ramp(beat, BEATS.end + 0.3, BEATS.end + 0.8)}" transform="translate(${now.width / 2 - pick(218, 232)} ${stop.y + pick(152, 172)}) scale(${size / 1024})"><path d="${brain}" fill="${INK}"/><path d="${bolt}" fill="${IVORY}"/></g>`;
}

/** The first line, which shrinks with the page it's written on, and the line under the sky. */
export function lines(now: Moment, view: View): Layer[] {
  const { lang, pick } = now;
  const cut = cutOf(now);
  const middle = project(view, 0, 0);
  const question = LINES[lang].question[cut];

  return [
    ...words(now, question, {
      color: INK,
      id: "question",
      on: question.split(/\s/u).map((_, index) => (index < 2 ? -1 : index * 0.16 - 0.1)),
      out: BEATS.out + 0.5,
      size: pick(lang === "en" ? 236 : 214, 184),
      x: DOT[cut].x - pick(20, 18),
      y: DOT[cut].y + pick(54, 50),
    }).map((layer) => ({
      ...layer,
      origin: `${pick(20, 18)}px ${pick(-54, -50)}px`,
      scale: view.zoom / 1.24,
      x: layer.x + (middle.x - DOT[cut].x),
      y: layer.y + (middle.y - DOT[cut].y),
    })),
    ...words(now, LINES[lang].sky, {
      color: CREAM,
      id: "sky",
      on: BEATS.sky - 0.75,
      out: BEATS.goal - 0.5,
      size: pick(150, 112),
      x: pick(96, 120),
      y: pick(700, 990),
    }),
  ];
}
