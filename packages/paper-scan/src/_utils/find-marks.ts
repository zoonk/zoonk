import { type GrayImage } from "../gray-image.ts";
import { findDarkPixels } from "./dark-pixels.ts";
import { fitSquare } from "./fit-square.ts";
import { guessSquares } from "./guess-squares.ts";
import { type Point, halve } from "./image.ts";
import { simplifyOutline, walkOutlines } from "./outlines.ts";
import { type PatternBook, readPattern } from "./read-pattern.ts";

/** Above this, outlines are found in a smaller copy and read in the full picture. */
const MAX_PIXELS = 4_000_000;

export type Mark = {
  /** Top left, top right, bottom right and bottom left of the mark as it was printed. */
  corners: Point[];
  index: number;
  sureness: number;
};

export function findMarks({ book, image }: { book: PatternBook; image: GrayImage }): Mark[] {
  const { scale, small } = shrink(image);
  const marks: Mark[] = [];

  walkOutlines({
    dark: findDarkPixels(small),
    height: small.height,
    onOutline: (points, count) => {
      for (const guess of guessSquares(simplifyOutline(points, count))) {
        const square = guess.map((point) => enlarge(point, scale));
        const mark = isTaken(marks, square) ? null : readSquare({ book, image, square });

        if (mark) {
          keepBest(marks, mark);
        }
      }
    },
    width: small.width,
  });

  return marks;
}

function shrink(image: GrayImage) {
  let small = image;
  let scale = 1;

  while (small.width * small.height > MAX_PIXELS) {
    small = halve(small);
    scale *= 2;
  }

  return { scale, small };
}

function enlarge({ x, y }: Point, scale: number): Point {
  return { x: (x + 0.5) * scale - 0.5, y: (y + 0.5) * scale - 0.5 };
}

function readSquare({
  book,
  image,
  square,
}: {
  book: PatternBook;
  image: GrayImage;
  square: Point[];
}): Mark | null {
  const corners = fitSquare({ image, square });

  return corners && readPattern({ book, corners, image });
}

function isTaken(marks: Mark[], square: Point[]) {
  return marks.some((mark) => mark.sureness > 0.8 && overlaps(mark.corners, square));
}

function keepBest(marks: Mark[], mark: Mark) {
  const same = marks.findIndex((other) => overlaps(other.corners, mark.corners));

  if (same === -1) {
    marks.push(mark);
  } else if (mark.sureness > marks[same]!.sureness) {
    marks[same] = mark;
  }
}

function overlaps(one: Point[], other: Point[]) {
  const a = middle(one);
  const b = middle(other);
  const side = Math.hypot(one[0]!.x - one[1]!.x, one[0]!.y - one[1]!.y);

  return Math.hypot(a.x - b.x, a.y - b.y) < side / 2;
}

function middle(corners: Point[]): Point {
  return {
    x: corners.reduce((sum, corner) => sum + corner.x, 0) / corners.length,
    y: corners.reduce((sum, corner) => sum + corner.y, 0) / corners.length,
  };
}
