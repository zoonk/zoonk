/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import { along, ink, out, page } from "../../../i-want-to/poster.mts";
import { type Color, fit, line } from "../../../i-want-to/type.mts";
import { block, say, shot, want } from "./shot.mts";

const GROUNDS: readonly (readonly [Color, Color])[] = [
  ["ink", "cream"],
  ["cream", "ink"],
  ["cobalt", "cream"],
  ["cream", "cobalt"],
];

/** The beats the fast goals land on: eighth notes, then sixteenths into the stop. */
const FAST = [0, 0.5, 1, 1.5, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75] as const;

export const fast = shot("fast", 4, (now) => {
  const { beat, pick, width } = now;
  const index = FAST.findLastIndex((at) => beat >= at - 1e-6);
  const goal = say(now).fast[index];
  const [ground, color] = GROUNDS[index % GROUNDS.length] ?? (["cream", "ink"] as const);

  if (!goal) {
    throw new Error("No goal to flash");
  }

  const lines = goal.lines.split("\n");
  const wide = fit(lines, 1640, 400);

  const rows = pick(
    lines.map((text, at) => ({ size: wide, text, y: 600 + at * wide * 0.93 })),
    block(now, goal.lines, { most: 520, top: 490, width: 880 }),
  );

  const age = beat - (FAST[index] ?? 0);
  const push = 1 + 0.09 * (1 - out(along(age, 0, 0.3)));
  const y = pick(600, 800);

  return {
    layers: [
      page(
        now,
        ground,
        `${want(
          now,
          color,
        )}<g transform="translate(${width * 0.05} ${y}) scale(${push}) translate(${-width * 0.05} ${-y})">${rows
          .map((row) => ink(line(row.text, row.size, pick(95, 90), row.y), color))
          .join("")}</g>`,
      ),
    ],
  };
});
