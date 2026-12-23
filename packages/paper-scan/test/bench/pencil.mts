import { BUBBLE_RADIUS, type Bubble, type SheetPage } from "@zoonk/paper-scan/layout-sheet";
import { type Random } from "./random.mts";

export function pencil({
  bubble,
  hand,
  random,
}: {
  bubble: Bubble;
  hand: { press: number; style: string };
  random: Random;
}) {
  const wobble = () => random.normal() * 0.18;
  const x = bubble.x + wobble() * 1.4;
  const y = bubble.y + wobble() * 1.4;
  const press = Math.min(Math.max(hand.press * random.between(0.85, 1.15), 0.12), 1);

  const line = (points: [number, number][], width: number) =>
    `<path d="M${points.map(([px, py]) => `${(x + px).toFixed(2)} ${(y + py).toFixed(2)}`).join("L")}" fill="none" stroke="#2b2b30" stroke-linecap="round" stroke-linejoin="round" stroke-width="${width}" stroke-opacity="${press.toFixed(2)}"/>`;

  if (hand.style === "cross") {
    const size = random.between(1.5, 2.3);

    return (
      line(
        [
          [-size, -size + wobble()],
          [size, size + wobble()],
        ],
        random.between(0.5, 0.8),
      ) +
      line(
        [
          [size, -size + wobble()],
          [-size, size + wobble()],
        ],
        random.between(0.5, 0.8),
      )
    );
  }

  if (hand.style === "tick") {
    return line(
      [
        [-1.7, 0],
        [-0.4, 1.6],
        [2.2, -2.2],
      ],
      random.between(0.6, 0.9),
    );
  }

  const radius =
    BUBBLE_RADIUS *
    (hand.style === "sloppy" ? random.between(0.65, 1.15) : random.between(0.85, 1.05));

  const rows = hand.style === "sloppy" ? 6 : 9;

  return line(
    Array.from({ length: rows }, (_, i): [number, number] => {
      const down = ((i + 0.5) / rows) * 2 - 1;
      const reach = Math.sqrt(1 - down * down) * radius;

      return [(i % 2 === 0 ? -reach : reach) + wobble() * 0.5, down * radius];
    }),
    random.between(0.55, 0.85),
  );
}

/** A mark rubbed out: a soft gray patch, and sometimes a trace of the line. */
export function eraser({
  bubble,
  hand,
  random,
}: {
  bubble: Bubble;
  hand: { press: number; style: string };
  random: Random;
}) {
  const left = random.between(0.04, 0.2);

  return `<circle cx="${bubble.x}" cy="${bubble.y}" r="3" fill="#555" fill-opacity="${(left * hand.press * 0.5).toFixed(3)}"/>${pencil(
    { bubble, hand: { ...hand, press: 0 }, random },
  ).replaceAll(/stroke-opacity="[^"]+"/gu, `stroke-opacity="${(left * hand.press).toFixed(3)}"`)}`;
}

export function coffee(page: SheetPage, random: Random) {
  const x = random.between(0.2, 0.8) * page.width;
  const y = random.between(0.25, 0.8) * page.height;

  return `<circle cx="${x}" cy="${y}" r="32" fill="#8a5a2b" fill-opacity="${random.between(0.08, 0.3).toFixed(2)}"/><circle cx="${x}" cy="${y}" r="33" fill="none" stroke="#6b3f17" stroke-width="2" stroke-opacity="${random.between(0.2, 0.5).toFixed(2)}"/>`;
}
