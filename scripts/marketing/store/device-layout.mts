/* oxlint-disable no-magic-numbers -- Artwork coordinates on a 720-unit canvas. */
import { MARKET_SAMPLES } from "../studio/src/store/store-markets.ts";
import { type Parts, type Request } from "./composition.mts";
import { nativeScene } from "./native.mts";

type Screen = ReturnType<Parts["screen"]>;

function fit(screen: Screen, center: number, top: number, width: number, height: number) {
  const span = Math.min(width, height / screen.ratio);
  return screen.draw(center - span / 2, top + (height - span * screen.ratio) / 2, span);
}

function workingArea(req: Request, { screen }: Parts) {
  const { canvas, scene, market } = req;
  const native = nativeScene(req);

  if (native) {
    return screen(canvas.id, native);
  }

  const cover = canvas.width === 1398 || (canvas.width === 1440 && canvas.id === "foldable");
  const variant = cover ? "cover" : "tablet";
  const wide = canvas.id === "desktop" || canvas.id === "tablet-10";

  if (wide && ["lesson", "earth", "mock", "duel"].includes(scene)) {
    return screen("spread", scene === "lesson" ? "balance" : scene);
  }

  if (scene === "speaking") {
    return screen(variant, "call");
  }

  if (scene === "review") {
    return screen(variant, "solution");
  }

  if (["exam", "retry", "work"].includes(scene)) {
    const name = wide && scene === "work" ? "query" : scene;
    return screen(wide ? "spread" : variant, `${name}.${market}`);
  }

  return screen(variant, scene === "progress" ? `stage.${scene}` : scene);
}

type Area = { height: number; short: boolean; top: number; space: number };

function studyPlan(
  { market, scene }: Request,
  { piece, buddy, screen }: Parts,
  { short, top, space }: Area,
) {
  const key = scene === "examPlan" ? market : scene;
  const goal = screen("tablet", `goal.${key}`);
  const plan = screen("tablet", `ready.${key}`);
  const language = scene === "languagePlan";

  if (short) {
    const art = language
      ? buddy("happy", 75, top, 193, -7)
      : piece("perspective", -34, top + 13, 199, -12) + piece("balance", 134, top + 36, 211, 9);

    return (
      art + fit(goal, 183, top + space * 0.57, 334, space * 0.37) + fit(plan, 531, top, 347, space)
    );
  }

  const width = Math.min(658, (space - 110) / (goal.ratio + plan.ratio));
  const room = space - width * (goal.ratio + plan.ratio) - 24;
  const y = top + room * 0.75;
  const size = Math.min(495, room * 0.8 + 55);

  const art = language
    ? buddy("happy", 360 - size / 2, y - size * 0.87, size, -7)
    : piece("perspective", -100, y - size * 0.74, size, -13) +
      piece("balance", 415, y - size * 0.68, size, 9) +
      buddy("cheer", 360 - size * 0.5, y - size * 0.86, size, 8);

  return (
    art +
    goal.draw(360 - width / 2, y, width) +
    plan.draw(360 - width / 2, y + width * goal.ratio + 16, width)
  );
}

function tutor({ screen, piece, buddy }: Parts, { height, short, top, space }: Area) {
  const chat = screen("tablet", "tutor");

  if (short) {
    return (
      piece("molecule", 4, top + space * 0.12, 291, -9) +
      buddy("kind", 79, top + space * 0.34, 210, 8) +
      fit(chat, 501, top, 416, space)
    );
  }

  const room = space - 650 * chat.ratio;
  const size = Math.min(542, room * 0.74);
  const y = height - room * 0.2 - 650 * chat.ratio;

  return (
    piece("molecule", -24, y - room * 0.72, Math.min(640, room * 0.45 + 327), -9) +
    buddy("kind", 634 - size * 0.86, y - size * 0.95, size, 8) +
    chat.draw(35, y, 650)
  );
}

function pair(
  scene: Request["scene"],
  main: Screen,
  { buddy, screen }: Parts,
  { short, top, space }: Area,
) {
  const first = scene === "feedback" ? screen("tablet", "call") : main;

  let last = main;

  if (scene === "result") {
    last = screen("tablet", "review");
  } else if (scene === "progress") {
    last = screen("tablet", `next.${scene}`);
  } else if (scene === "duel") {
    last = screen("tablet", "win");
  }

  if (short) {
    const offset = scene === "result" ? space * 0.52 : 0;

    return (
      (offset ? buddy("cheer", 65, top - 9, 217) : "") +
      fit(first, 180, top + offset, 330, space - offset) +
      fit(last, 539, top, 332, space)
    );
  }

  const span = Math.min(645, (space - 24) / (first.ratio + last.ratio));
  const gap = space - span * (first.ratio + last.ratio) - 16;
  const start = top + gap * 0.7;
  const size = Math.min(426, gap * 0.83);

  const art =
    size > 90 && scene !== "progress"
      ? buddy("cheer", 360 - size / 2, start - size * 0.83, size)
      : "";

  return (
    art +
    first.draw(360 - span / 2, start, span) +
    last.draw(360 - span / 2, start + span * first.ratio + 16, span)
  );
}

function single(
  { canvas, scene }: Request,
  main: Screen,
  { buddy, piece }: Parts,
  { short, top, space }: Area,
) {
  if (short) {
    const span = Math.min(677, space / main.ratio);

    if (span > 560) {
      return fit(main, 360, top, 686, space);
    }

    return buddy("happy", 15, top + space * 0.12, 218, -7) + fit(main, 454, top, 494, space);
  }

  const width = Math.min(666, (space - 8) / main.ratio);
  const room = space - width * main.ratio;
  const y = top + room * (space > 1100 ? 0.72 : 0.82);

  const accents: Record<string, string> = {
    earth: "waves",
    lesson: canvas.id === "duo" ? "balance" : "notationPlayer",
    work: "vaccine",
  };

  const accent = accents[scene] ?? "perspective";
  const alone = ["intro", "reply", "speaking", "review"].includes(scene);
  const size = Math.min(alone ? 602 : 469, room * 0.81);

  const art = alone
    ? buddy("happy", 360 - size / 2, y - size * 0.9, size, -7)
    : piece(accent, -40, y - Math.min(450, room * 0.67), Math.min(505, 300 + room * 0.23), -10) +
      buddy("happy", 338, y - size * 0.93, size, 8);

  return (room > 135 ? art : "") + main.draw(360 - width / 2, y, width);
}

function content(req: Request, parts: Parts, area: Area) {
  const { scene } = req;
  const { piece } = parts;
  const { top, space, height, short } = area;

  if (["plan", "languagePlan", "examPlan"].includes(scene)) {
    return studyPlan(req, parts, area);
  }

  if (scene === "tutor") {
    return tutor(parts, area);
  }

  if (scene === "motion") {
    return short
      ? piece("wideScale", 24, top + 15, 321, -4) +
          piece("wideCurve", 353, top + space * 0.24, 337, 4)
      : piece("wideScale", 21, top + 39, 642, -5) + piece("wideCurve", 68, height - 302, 633, 4);
  }

  const main = workingArea(req, parts);

  return ["result", "feedback", "progress"].includes(scene) ||
    (scene === "duel" && ["ipad", "tablet-7"].includes(req.canvas.id))
    ? pair(scene, main, parts, area)
    : single(req, main, parts, area);
}

export function deviceLayout(req: Request, parts: Parts, height: number) {
  const { under, caption, plus, buddy } = parts;
  const quiet = ["tablet-7", "tablet-10", "desktop"].includes(req.canvas.id);
  const short = height <= 720;
  const headline = short ? 134 : 213;
  const top = (quiet ? 16 : headline) + (plus ? 32 : 0);
  const space = height - top - 17;

  const sql = req.scene === "work" && !MARKET_SAMPLES[req.market].practice;

  const mark =
    !quiet &&
    (req.scene === "motion" ||
      (req.canvas.id === "ipad" && (sql || ["earth", "exam", "retry"].includes(req.scene))));

  const width = mark ? 492 : 654;
  const title = caption(33, quiet ? 9 : headline * 0.115, width, short ? 51 : 76, quiet);
  const zu = mark ? buddy("cheer", 545, 0, short ? 138 : 173, 8) : "";
  return under + title + zu + content(req, parts, { height, short, space, top });
}
