import { type Point } from "./image.ts";

/** Row-major 3 by 3, with the last number fixed at 1. */
export type Homography = Float64Array;

/** Least squares over four or more pairs, so extra corners average their errors out. */
export function fitHomography({
  from,
  to,
}: {
  from: readonly Point[];
  to: readonly Point[];
}): Homography | null {
  const normal = Array.from({ length: 8 }, () => new Float64Array(9));

  for (const [i, source] of from.entries()) {
    const target = to[i]!;

    addEquation(normal, [
      source.x,
      source.y,
      1,
      0,
      0,
      0,
      -source.x * target.x,
      -source.y * target.x,
      target.x,
    ]);

    addEquation(normal, [
      0,
      0,
      0,
      source.x,
      source.y,
      1,
      -source.x * target.y,
      -source.y * target.y,
      target.y,
    ]);
  }

  return solve(normal);
}

function addEquation(normal: Float64Array[], row: number[]) {
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 9; j++) {
      normal[i]![j]! += row[i]! * row[j]!;
    }
  }
}

function solve(rows: Float64Array[]): Homography | null {
  for (let column = 0; column < 8; column++) {
    let pivot = column;

    for (let row = column + 1; row < 8; row++) {
      if (Math.abs(rows[row]![column]!) > Math.abs(rows[pivot]![column]!)) {
        pivot = row;
      }
    }

    const pivotRow = rows[pivot]!;

    if (Math.abs(pivotRow[column]!) < 1e-9) {
      return null;
    }

    rows[pivot] = rows[column]!;
    rows[column] = pivotRow;

    for (let row = 0; row < 8; row++) {
      if (row !== column) {
        const factor = rows[row]![column]! / pivotRow[column]!;

        for (let at = column; at < 9; at++) {
          rows[row]![at]! -= factor * pivotRow[at]!;
        }
      }
    }
  }

  const answer = new Float64Array(9);
  answer[8] = 1;

  for (let i = 0; i < 8; i++) {
    answer[i] = rows[i]![8]! / rows[i]![i]!;
  }

  return answer;
}

export function mapPoint(matrix: Homography, x: number, y: number): Point {
  const depth = matrix[6]! * x + matrix[7]! * y + matrix[8]!;

  return {
    x: (matrix[0]! * x + matrix[1]! * y + matrix[2]!) / depth,
    y: (matrix[3]! * x + matrix[4]! * y + matrix[5]!) / depth,
  };
}
