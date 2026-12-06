import { describe, expect, it } from "vitest";
import {
  type BoardPoint,
  boardBounds,
  interiorAngles,
  keyOffset,
  minimumArea,
  moveCorner,
} from "./board-geometry";

const triangle: BoardPoint[] = [
  { id: "a", movable: true, x: 0, y: 0 },
  { id: "b", movable: false, x: 4, y: 0 },
  { id: "c", movable: true, x: 1, y: 3 },
];

const rightTriangle: BoardPoint[] = [
  { id: "a", movable: false, x: 0, y: 0 },
  { id: "b", movable: true, track: "horizontal", x: 4, y: 0 },
  { id: "c", movable: true, track: "vertical", x: 0, y: 3 },
];

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

describe(interiorAngles, () => {
  it("measures a dent in a shape as more than 180°", () => {
    const arrow = [
      { x: 0, y: 0 },
      { x: 4, y: 2 },
      { x: 0, y: 4 },
      { x: 1, y: 2 },
    ];

    const angles = interiorAngles(arrow);

    expect(angles[3]).toBeGreaterThan(180);
    expect(sum(angles)).toBeCloseTo(360);
  });
});

describe(moveCorner, () => {
  const step = 1;
  const bounds = boardBounds({ measure: "angleSum", points: triangle, step });
  const minArea = minimumArea(triangle);
  const base = { bounds, measure: "angleSum" as const, minArea, points: triangle, step };

  it("keeps fixed corners in place and refuses shapes that flatten", () => {
    expect(moveCorner({ ...base, index: 1, to: { x: 5, y: 1 } })).toBeNull();
    expect(moveCorner({ ...base, index: 2, to: { x: 2, y: 0 } })).toBeNull();
  });

  it("slides a corner on a track only along it", () => {
    const rightBounds = boardBounds({ measure: "pythagoras", points: rightTriangle, step });

    const moved = moveCorner({
      ...base,
      bounds: rightBounds,
      index: 1,
      measure: "pythagoras",
      minArea: minimumArea(rightTriangle),
      points: rightTriangle,
      to: { x: 5, y: 2 },
    });

    expect(moved?.[1]).toMatchObject({ x: 5, y: 0 });
  });
});

describe(moveCorner, () => {
  it("refuses a move that makes a quadrilateral's sides cross", () => {
    const square: BoardPoint[] = [
      { id: "a", movable: false, x: 0, y: 0 },
      { id: "b", movable: true, x: 4, y: 0 },
      { id: "c", movable: false, x: 4, y: 4 },
      { id: "d", movable: false, x: 0, y: 4 },
    ];

    const bounds = { maxX: 10, maxY: 10, minX: -10, minY: -10 };
    const base = { bounds, index: 1, measure: "angleSum" as const, minArea: 0, points: square };

    expect(moveCorner({ ...base, step: 1, to: { x: 5, y: 1 } })).not.toBeNull();
    expect(moveCorner({ ...base, step: 1, to: { x: 2, y: 6 } })).toBeNull();
  });
});

describe(keyOffset, () => {
  it("moves a free corner with each arrow and a tracked corner with any arrow along its track", () => {
    expect(keyOffset({ key: "ArrowUp", step: 1, track: undefined })).toStrictEqual({ x: 0, y: 1 });

    expect(keyOffset({ key: "ArrowUp", step: 1, track: "horizontal" })).toStrictEqual({
      x: 1,
      y: 0,
    });

    expect(keyOffset({ key: "ArrowLeft", step: 2, track: "vertical" })).toStrictEqual({
      x: 0,
      y: -2,
    });

    expect(keyOffset({ key: "Enter", step: 1, track: undefined })).toBeNull();
  });
});
