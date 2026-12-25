import { MARKET_SAMPLES } from "../studio/src/store/store-markets.ts";
/* oxlint-disable no-magic-numbers -- Art direction in CSS pixels, including rotation and crop rectangles. */
import { EARTH_HEIGHT, LESSON_HEIGHT, SQL_HEIGHT } from "./capture-scenes.mts";
import { type Parts, type Request } from "./composition.mts";

export function plan(
  { scene, market }: Request,
  { piece, buddy }: Parts,
  spanHeight: number,
  y: number,
) {
  const name = scene === "examPlan" ? market : scene;

  const row =
    name === "languagePlan"
      ? buddy("happy", 113, y - 31, 176, -9)
      : piece("geometryBoard", -30, y, 166, -12, 16) +
        piece("balance", 274, y + 8, 166, 12, 14) +
        piece("numberLine", 99, y + 11, 206, 5, 13);

  const input = y + Math.max(86, (spanHeight - y) * 0.185);
  const spanWidth = Math.min(364, (spanHeight - input - 12) * 0.625);

  return (
    row +
    piece(`goal.${name}`, (402 - spanWidth) / 2, input, spanWidth, 0, 17) +
    piece(`ready.${name}`, (402 - spanWidth) / 2, input + spanWidth * 0.347, spanWidth, 0, 23)
  );
}

type Hero = { name: string; height: number; cut?: readonly [number, number] };

export function hero({ market, scene }: Request): Hero {
  const layouts: Partial<Record<Request["scene"], Hero>> = {
    duel: { cut: [152, 401], height: 401, name: "win" },
    earth: { height: EARTH_HEIGHT, name: scene },
    exam: { height: 961, name: `${scene}.${market}` },
    feedback: { cut: [49, 352], height: 352, name: scene },
    intro: { height: 492, name: scene },
    lesson: { height: LESSON_HEIGHT, name: scene },
    mock: { height: 670, name: scene },
    motion: { height: 300, name: "triangle" },
    reply: { height: 646, name: scene },
    result: { cut: [0, 126], height: 126, name: scene },
    retry: { height: 961, name: `${scene}.${market}` },
    review: { cut: [55, 385], height: 385, name: "solution" },
    speaking: { height: 620, name: "call" },
    tutor: { height: 396, name: scene },
    work: {
      height: MARKET_SAMPLES[market].practice ? 790 : SQL_HEIGHT,
      name: `${scene}.${market}`,
    },
  };

  const layout = layouts[scene];

  if (!layout) {
    throw new Error(`Missing Hero layout for ${scene}`);
  }

  return layout;
}
