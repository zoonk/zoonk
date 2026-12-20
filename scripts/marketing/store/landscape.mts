/* oxlint-disable no-magic-numbers -- Art direction in CSS pixels, including crop rectangles. */
import { MARKET_SAMPLES } from "../../../apps/main/src/lib/public/store-markets.ts";
import { type Parts, type Request } from "./composition.mts";

type Slice = [string, number, number];
type Pair = [Slice, Slice];

function pair({ scene, market }: Request): Pair {
  const name = `${scene}.${market}`;

  const layouts: Partial<Record<Request["scene"], Pair>> = {
    duel: [
      ["duel", 53, 365],
      ["win", 155, 402],
    ],
    earth: [
      ["earth", 0, 374],
      ["earth", 375, 319],
    ],
    exam: [
      [name, 73, 365],
      [name, 440, 521],
    ],
    feedback: [
      ["call", 69, 271],
      ["feedback", 55, 325],
    ],
    intro: [
      ["intro", 0, 492],
      ["call", 0, 347],
    ],
    lesson: [
      ["lesson", 0, 502],
      ["lesson", 530, 196],
    ],
    mock: [
      ["mock", 0, 493],
      ["solution", 55, 385],
    ],
    reply: [
      ["reply", 0, 368],
      ["reply", 421, 225],
    ],
    result: [
      ["result", 0, 126],
      ["review", 55, 390],
    ],
    retry: [
      [name, 73, 365],
      [name, 440, 521],
    ],
    review: [
      ["review", 55, 390],
      ["solution", 55, 385],
    ],
    speaking: [
      ["call", 0, 347],
      ["feedback", 55, 325],
    ],
    work: MARKET_SAMPLES[market].practice
      ? [
          [name, 0, 413],
          [name, 618, 172],
        ]
      : [
          [name, 66, 404],
          [name, market === "en-US" ? 491 : 518, market === "en-US" ? 529 : 502],
        ],
  };

  const layout = layouts[scene];

  if (!layout) {
    throw new Error(`Missing Pair layout for ${scene}`);
  }

  return layout;
}

function screens(req: Request, parts: Parts, top: number, space: number) {
  const { scene } = req;
  const { piece, buddy } = parts;
  const [left, right] = pair(req);

  const place = ([name, start, height]: Slice, center: number, shift = 0) => {
    const width = Math.min(327, ((space - 18) * 360) / height);

    return piece(
      name,
      center - width / 2,
      top + (space - (height * width) / 360) / 2 + shift,
      width,
      0,
      17,
      [start, height],
    );
  };

  if (scene === "lesson") {
    return (
      place(left, 177) +
      piece("notationPlayer", 367, top + space * 0.055, 287, -5, 16) +
      place(right, 519, space * 0.215)
    );
  }

  if (scene === "result") {
    return (
      buddy("cheer", 77, top + space * 0.03, 206) +
      place(left, 180, space * 0.225) +
      place(right, 520)
    );
  }

  if (scene === "work" && MARKET_SAMPLES[req.market].practice) {
    return (
      place(left, 178) +
      buddy("cheer", 427, top + space * 0.015, 198) +
      place(right, 522, space * 0.22)
    );
  }

  return place(left, 178) + place(right, 522);
}

export function wide(req: Request, parts: Parts, height: number) {
  const { scene, canvas, market } = req;
  const { piece, caption, buddy, plus, under } = parts;
  const tablet = canvas.id === "tablet-10" || canvas.id === "desktop";
  const spaceAbove = plus ? 38 : 0;
  const top = tablet ? spaceAbove : 152 + spaceAbove;
  const space = height - top;
  const middle = top + space / 2;
  const base = under + caption(30, tablet ? 11 : 22, 635, 52, tablet);

  if (scene === "tutor") {
    return (
      base +
      piece("moleculeBuilder", 8, middle - 117, 290, -8, 20) +
      buddy("kind", 132, middle - 42, 194, 8) +
      piece("tutor", 351, middle - 169, 321)
    );
  }

  if (scene === "motion") {
    return (
      base + piece("triangle", 22, middle - 138, 315, -4) + piece("curve", 356, middle - 95, 326, 4)
    );
  }

  if (scene === "notes") {
    return (
      base +
      buddy("happy", 35, middle - 135, 262, 5) +
      piece("notes", 339, middle - 242, 330, 0, 20, [55, 530])
    );
  }

  if (["plan", "examPlan", "languagePlan"].includes(scene)) {
    const id = scene === "examPlan" ? market : scene;

    const left =
      scene === "languagePlan"
        ? buddy("happy", 53, middle - 160, 221, -8)
        : piece("geometryBoard", -20, middle - 143, 182, -8) +
          piece("balance", 164, middle - 96, 158, 10);

    const width = Math.min(344, ((space - 30) * 360) / 452);

    return (
      base +
      left +
      piece(`goal.${id}`, 24, middle + 25, 301, 0, 19) +
      piece(`ready.${id}`, 516 - width / 2, middle - width * 0.61, width)
    );
  }

  return base + screens(req, parts, top, space);
}
