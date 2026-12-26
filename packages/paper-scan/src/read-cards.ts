import { findMarks } from "./_utils/find-marks.ts";
import { type Point } from "./_utils/image.ts";
import { CARD_PATTERNS } from "./_utils/mark-shape.ts";
import { makePatternBook } from "./_utils/read-pattern.ts";
import { type Answer, CARD_ANSWERS } from "./draw-card.ts";
import { type GrayImage } from "./gray-image.ts";

export type SeenCard = {
  /** Null while the card is on its way from one side to the next. */
  answer: Answer | null;
  /** Clockwise around the mark in the picture, from the top left as it's held. */
  corners: Point[];
  number: number;
  /** From 0 to 1: how far this reading is from any other card or side. */
  sureness: number;
};

const CARD_BOOK = makePatternBook(CARD_PATTERNS);

/** Every card in one camera frame. The frame's top must be the room's top. */
export function readCards(frame: GrayImage): SeenCard[] {
  return findMarks({ book: CARD_BOOK, image: frame }).map(({ corners, index, sureness }) => {
    const quarterTurns = turnOf(corners);
    const nearest = Math.round(quarterTurns);
    const isLevel = Math.abs(quarterTurns - nearest) <= MAX_TILT;
    const up = (nearest + 4) % 4;

    return {
      answer: isLevel ? CARD_ANSWERS[(4 - up) % 4]! : null,
      corners: corners.map((_, i) => corners[(i + 4 - up) % 4]!),
      number: index + 1,
      sureness,
    };
  });
}

/** 35 degrees, so the ten around a corner answer nothing. */
const MAX_TILT = 35 / 90;

/** How far the card is turned clockwise from A, in quarter turns from -2 to 2. */
function turnOf([topLeft, topRight, bottomRight, bottomLeft]: Point[]) {
  const x = topLeft!.x + topRight!.x - bottomLeft!.x - bottomRight!.x;
  const y = topLeft!.y + topRight!.y - bottomLeft!.y - bottomRight!.y;

  return Math.atan2(x, -y) / (Math.PI / 2);
}
