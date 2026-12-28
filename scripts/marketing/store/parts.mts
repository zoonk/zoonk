import { MARKET_SAMPLES } from "../studio/src/store/store-markets.ts";
/* oxlint-disable no-magic-numbers -- Art direction in CSS pixels, including rotation and crop rectangles. */
import { type Parts, type Request } from "./composition.mts";

export function plan(
  { scene, market }: Request,
  { piece, buddy, screen }: Parts,
  spanHeight: number,
  y: number,
) {
  const name = scene === "examPlan" ? market : scene;

  const row =
    name === "languagePlan"
      ? buddy("happy", 113, y - 31, 176, -9)
      : piece("perspective", -30, y, 166, -12, 16) +
        piece("balance", 274, y + 8, 166, 12, 14) +
        piece("vaccine", 99, y + 11, 206, 5, 13);

  const input = y + Math.max(86, (spanHeight - y) * 0.185);
  const spanWidth = Math.min(364, (spanHeight - input - 12) * 0.625);
  const goal = screen("goal", name);
  const ready = input + spanWidth * 0.347;

  return (
    row +
    goal.draw(
      (402 - spanWidth) / 2,
      Math.min(input, ready - 14 - spanWidth * goal.ratio),
      spanWidth,
    ) +
    piece(`ready.${name}`, (402 - spanWidth) / 2, ready, spanWidth, 0, 23)
  );
}

type Hero = { name: string; height: number; cut?: readonly [number, number] };

export function hero({ market, scene }: Request): Hero {
  const layouts: Partial<Record<Request["scene"], Hero>> = {
    earth: { height: 810, name: scene },
    exam: { height: 961, name: `${scene}.${market}` },
    feedback: { cut: [49, 352], height: 352, name: scene },
    intro: { height: 492, name: scene },
    lesson: { height: 526, name: scene },
    mock: { height: 670, name: scene },
    reply: { height: 646, name: scene },
    retry: { height: 961, name: `${scene}.${market}` },
    review: { cut: [55, 385], height: 385, name: "solution" },
    speaking: { height: 620, name: "call" },
    work: { height: MARKET_SAMPLES[market].practice ? 790 : 884, name: `${scene}.${market}` },
  };

  const layout = layouts[scene];

  if (!layout) {
    throw new Error(`Missing Hero layout for ${scene}`);
  }

  return layout;
}
