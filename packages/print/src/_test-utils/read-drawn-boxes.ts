import { type PDFDocument } from "pdf-lib";
import { readOperations } from "../server/pdf-operations";
import { readPageContent } from "../server/pdf-streams";

type Matrix = [number, number, number, number, number, number];
type Point = { x: number; y: number };
type Box = { height: number; width: number; x: number; y: number };

const MM_PER_INCH = 25.4;
const POINTS_PER_INCH = 72;
const MM_PER_POINT = MM_PER_INCH / POINTS_PER_INCH;
const POINT_LENGTH = 2;

function multiply(left: Matrix, right: Matrix): Matrix {
  return [
    left[0] * right[0] + left[1] * right[2],
    left[0] * right[1] + left[1] * right[3],
    left[2] * right[0] + left[3] * right[2],
    left[2] * right[1] + left[3] * right[3],
    left[4] * right[0] + left[5] * right[2] + right[4],
    left[4] * right[1] + left[5] * right[3] + right[5],
  ];
}

function toMatrix(operands: string[]): Matrix {
  const [xx = 1, xy = 0, yx = 0, yy = 1, x = 0, y = 0] = operands.map(Number);
  return [xx, xy, yx, yy, x, y];
}

/** The corners of a rectangle, or the point a line or a curve ends at. */
function toPoints({ name, operands }: { name: string; operands: string[] }): Point[] {
  const numbers = operands.map(Number);

  if (name === "re") {
    const [x = 0, y = 0, width = 0, height = 0] = numbers;

    return [
      { x, y },
      { x: x + width, y: y + height },
    ];
  }

  const [x = 0, y = 0] = numbers.slice(-POINT_LENGTH);
  return ["c", "l", "m"].includes(name) ? [{ x, y }] : [];
}

function toBox(points: Point[]): Box {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { height: Math.max(...ys) - y, width: Math.max(...xs) - x, x, y };
}

/** Every closed shape a page draws, in millimeters from the paper's top left corner. */
export function readDrawnBoxes({ index, pdf }: { index: number; pdf: PDFDocument }): Box[] {
  const page = pdf.getPage(index);
  const top = page.getHeight();
  const saved: Matrix[] = [];
  const shapes: Point[][] = [];
  const now: { matrix: Matrix } = { matrix: [1, 0, 0, 1, 0, 0] };

  for (const { name, operands } of readOperations(readPageContent({ page, pdf }))) {
    if (name === "q") {
      saved.push(now.matrix);
    } else if (name === "Q") {
      now.matrix = saved.pop() ?? now.matrix;
    } else if (name === "cm") {
      now.matrix = multiply(toMatrix(operands), now.matrix);
    }

    if (name === "m" || name === "re") {
      shapes.push([]);
    }

    const points = toPoints({ name, operands }).map(({ x, y }) => {
      const placed = multiply([1, 0, 0, 1, x, y], now.matrix);
      return { x: placed[4] * MM_PER_POINT, y: (top - placed[5]) * MM_PER_POINT };
    });

    shapes.at(-1)?.push(...points);
  }

  return shapes.filter((points) => points.length > 1).map((points) => toBox(points));
}
