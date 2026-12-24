/* oxlint-disable no-magic-numbers -- Where drawn cards and sheets lie, in the picture's own pixels. */
import { type Answer, CARD_ANSWERS, drawCard } from "@zoonk/paper-scan/draw-card";
import { drawSheet } from "@zoonk/paper-scan/draw-sheet";
import { type Drawing } from "@zoonk/paper-scan/drawing";
import { layoutSheet } from "@zoonk/paper-scan/layout-sheet";

export const FRAME = { height: 1000, width: 720 };

const INK = { black: "#111", gray: "#9a9a9a" };
const CAPITAL = 0.72;

function drawShapes({ shapes }: Drawing): string {
  return shapes
    .map((shape) => {
      if (shape.kind === "text") {
        const { ink, size, text, turn, x, y } = shape;
        return `<text x="${x}" y="${y}" font-size="${size / CAPITAL}" font-family="sans-serif" text-anchor="middle" dominant-baseline="central" fill="${INK[ink]}" transform="rotate(${turn} ${x} ${y})">${text}</text>`;
      }

      return shape.kind === "fill"
        ? `<path d="${shape.path}" fill="${INK[shape.ink]}" fill-rule="evenodd"/>`
        : `<path d="${shape.path}" fill="none" stroke="${INK[shape.ink]}" stroke-width="${shape.width}"/>`;
    })
    .join("");
}

function toPicture(inside: string): string {
  const { height, width } = FRAME;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><defs><radialGradient id="room" cx="50%" cy="10%" r="110%"><stop offset="0" stop-color="#8b8f98"/><stop offset=".45" stop-color="#565b66"/><stop offset="1" stop-color="#2a2d35"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#room)"/>${inside}</svg>`;

  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

type Point = { x: number; y: number };

/** Where a square's corners land once it's turned around its middle, clockwise from the top left. */
function turnCorners({ middle, side, turn }: { middle: Point; side: number; turn: number }) {
  const angle = (turn * Math.PI) / 180;
  const half = side / 2;

  return [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half],
  ].map(([x = 0, y = 0]) => ({
    x: middle.x + x * Math.cos(angle) - y * Math.sin(angle),
    y: middle.y + x * Math.sin(angle) + y * Math.cos(angle),
  }));
}

export type HeldCard = {
  answer: Answer;
  at: readonly [number, number];
  number: number;
  tilt: number;
};

const CARD = 104;
const HAND = "#c58f6c";

/** A room holding up its cards, and what a phone reads of it. */
export function drawRoom(cards: readonly HeldCard[]) {
  const picture = toPicture(
    cards
      .map(({ answer, at: [x, y], number, tilt }) => {
        const turn = tilt - CARD_ANSWERS.indexOf(answer) * 90;
        const drawing = drawCard({ number, side: CARD });

        return `<rect x="${x - 13}" y="${y + 40}" width="26" height="120" rx="13" fill="${HAND}"/><g transform="translate(${x} ${y}) rotate(${turn}) translate(${-CARD / 2} ${-CARD / 2})"><path d="${drawing.cut}" fill="#fff"/>${drawShapes(drawing)}</g>`;
      })
      .join(""),
  );

  return {
    cards: {
      ...FRAME,
      cards: cards.map(({ answer, at: [x, y], number, tilt }) => ({
        answer,
        corners: turnCorners({ middle: { x, y }, side: CARD, turn: tilt }),
        number,
        sureness: 1,
      })),
    },
    picture,
  };
}

const SHEET = { left: 90, scale: 2.55, top: 90 };

/** One student's sheet with its answers filled in, and where a phone finds each of them. */
export function drawFilledSheet({
  choices,
  name,
  picked,
  under,
}: {
  choices: number;
  name: string;
  picked: readonly number[];
  /** The line under the name: the test and its class. */
  under: string;
}) {
  const [page] = layoutSheet({
    paper: "a4",
    questions: picked.map((_, index) => ({ choices, number: index + 1 })),
  });

  if (!page) {
    throw new Error("A sheet has no page");
  }

  const { left, scale, top } = SHEET;
  const toFrame = ({ x, y }: Point) => ({ x: left + x * scale, y: top + y * scale });

  const marks = page.bubbles
    .map(({ bubbles, number }) => bubbles[picked[number - 1] ?? -1])
    .filter((bubble) => bubble !== undefined);

  const { x, y } = page.header;

  const words = `<g font-family="sans-serif" fill="#111"><text x="${x}" y="${y + 5}" font-size="4.6" font-weight="700">${name}</text><text x="${x}" y="${y + 10}" font-size="3">${under}</text></g>`;

  const inside = `<g transform="translate(${left} ${top}) scale(${scale})"><rect width="${page.width}" height="${page.height}" fill="#fff"/>${drawShapes(drawSheet({ code: { student: 4, test: 1, version: 0 }, page }))}${words}${marks.map((mark) => `<circle cx="${mark.x}" cy="${mark.y}" r="2.1" fill="#222"/>`).join("")}</g>`;

  return {
    picture: toPicture(inside),
    reading: {
      ...FRAME,
      seen: {
        nameStrip: null,
        outline: [
          { x: 0, y: 0 },
          { x: page.width, y: 0 },
          { x: page.width, y: page.height },
          { x: 0, y: page.height },
        ].map((point) => toFrame(point)),
        page: 1,
        rows: page.bubbles.map(({ bubbles, number }) => ({
          answer: picked[number - 1] ?? null,
          bubbles: bubbles.map((bubble) => toFrame(bubble)),
          isDoubtful: false,
          number,
          piece: "",
        })),
        sheet: 4,
        variant: "A",
        written: [],
      },
    },
  };
}
