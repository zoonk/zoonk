import "server-only";
import { DiagramFlawError } from "./diagram-shapes";
import { type MapRoom } from "./map-room";
import { type Box } from "./picture-labels";

type Point = { x: number; y: number };

/** A ship's way is found on squares this wide, small enough to keep the Channel open. */
const CELL = 4;

/** So much more than any way around that a ship only touches land to leave a port the coast hides. */
const LAND_COST = 1000;

/** Water beside land costs a little more, so a way keeps off the coast where it can. */
const COAST_COST = 1;

const DIAGONAL = Math.SQRT2;

/** A strait or a canal drawn shut is this many squares of land at most: any more, and a ship crosses a country. */
const LONGEST_CROSSING = 10;

const STEPS = [
  { across: 1, down: 0, length: 1 },
  { across: -1, down: 0, length: 1 },
  { across: 0, down: 1, length: 1 },
  { across: 0, down: -1, length: 1 },
  { across: 1, down: 1, length: DIAGONAL },
  { across: 1, down: -1, length: DIAGONAL },
  { across: -1, down: 1, length: DIAGONAL },
  { across: -1, down: -1, length: DIAGONAL },
] as const;

type Grid = { columns: number; costs: Float64Array; rows: number };

function readGrid({ land, within }: { land: MapRoom; within: Box }): Grid {
  const columns = Math.ceil(within.width / CELL);
  const rows = Math.ceil(within.height / CELL);
  const costs = new Float64Array(columns * rows);

  costs.forEach((_, index) => {
    const x = within.x + (index % columns) * CELL;
    const y = within.y + Math.floor(index / columns) * CELL;
    const share = land({ height: CELL, width: CELL, x, y });
    const near = land({ height: CELL * 3, width: CELL * 3, x: x - CELL, y: y - CELL });
    costs[index] = 1 + share * LAND_COST + near * COAST_COST;
  });

  return { columns, costs, rows };
}

function neighborsOf({ cell, grid: { columns, rows } }: { cell: number; grid: Grid }) {
  const column = cell % columns;
  const row = Math.floor(cell / columns);

  return STEPS.map(({ across, down, length }) => ({
    column: column + across,
    length,
    row: row + down,
  }))
    .filter((next) => next.column >= 0 && next.column < columns && next.row >= 0 && next.row < rows)
    .map((next) => ({ cell: next.row * columns + next.column, length: next.length }));
}

/** Costs are counted in quarters, so squares reached at the same cost wait together. */
const COST_PARTS = 4;

function findWay({ from, grid, to }: { from: number; grid: Grid; to: number }): number[] {
  const best = new Map([[from, 0]]);
  const before = new Map<number, number>();
  const waiting: number[][] = [[from]];

  for (let cost = 0; cost < Math.min(waiting.length, best.get(to) ?? Infinity); cost += 1) {
    const reached = waiting[cost]?.filter((cell) => best.get(cell) === cost) ?? [];

    reached.forEach((cell) => {
      neighborsOf({ cell, grid }).forEach((neighbor) => {
        const step = neighbor.length * (grid.costs[neighbor.cell] ?? 1) * COST_PARTS;
        const total = cost + Math.max(1, Math.round(step));

        if (total < (best.get(neighbor.cell) ?? Infinity)) {
          best.set(neighbor.cell, total);
          before.set(neighbor.cell, cell);
          (waiting[total] ??= []).push(neighbor.cell);
        }
      });
    });
  }

  const way: number[] = [];

  for (let cell: number | undefined = to; cell !== undefined; cell = before.get(cell)) {
    way.push(cell);
  }

  return way.toReversed();
}

/** What a straight line between two points costs, so a way is only straightened over open sea. */
function costOfLine({ from, grid, to }: { from: Point; grid: Grid; to: Point }): number {
  const length = Math.hypot(to.x - from.x, to.y - from.y) / CELL;
  const samples = Math.max(1, Math.ceil(length * 2));

  const total = Array.from({ length: samples + 1 }, (_, index) => {
    const share = index / samples;
    const column = Math.floor((from.x + (to.x - from.x) * share) / CELL);
    const row = Math.floor((from.y + (to.y - from.y) * share) / CELL);
    return grid.costs[row * grid.columns + column] ?? 1;
  }).reduce((sum, cost) => sum + cost, 0);

  return (total / (samples + 1)) * length;
}

/** Takes out the points a straight line passes as cheaply without, so a way isn't a staircase. */
function straighten({ grid, points }: { grid: Grid; points: readonly Point[] }): Point[] {
  const [from, ...rest] = points;

  if (!from || rest.length === 0) {
    return [...points];
  }

  const steps = rest.map((to, index) => costOfLine({ from: points[index] ?? to, grid, to }));
  let walked = 0;

  const farthest = rest.reduce((best, to, index) => {
    walked += steps[index] ?? 0;
    return costOfLine({ from, grid, to }) <= walked ? index : best;
  }, 0);

  return [from, ...straighten({ grid, points: rest.slice(farthest) })];
}

/** The most land in a row between the waters a ship leaves its port by and reaches the next one by. */
function longestCrossing({ cells, grid }: { cells: readonly number[]; grid: Grid }): number {
  const ashore = cells.map((cell) => (grid.costs[cell] ?? 1) > LAND_COST / 2);
  const [first, last] = [ashore.indexOf(false), ashore.lastIndexOf(false)];
  const way = first === -1 ? ashore : ashore.slice(first, last + 1);

  return way.reduce(
    ({ longest, run }, isLand) => {
      const next = isLand ? run + 1 : 0;
      return { longest: Math.max(longest, next), run: next };
    },
    { longest: 0, run: 0 },
  ).longest;
}

/** The way stays inside `within`, so an enlarged part never sends a ship around its own frame. */
export function findSeaRoute({
  land,
  stops,
  within,
}: {
  land: MapRoom;
  stops: readonly Point[];
  within: Box;
}): Point[] {
  const grid = readGrid({ land, within });
  const inside = stops.map(({ x, y }) => ({ x: x - within.x, y: y - within.y }));

  const cellOf = ({ x, y }: Point) =>
    Math.min(Math.floor(y / CELL), grid.rows - 1) * grid.columns +
    Math.min(Math.floor(x / CELL), grid.columns - 1);

  const legs = inside.slice(1).map((to, index) => {
    const from = inside[index] ?? to;

    const cells = findWay({ from: cellOf(from), grid, to: cellOf(to) }).slice(1, -1);

    if (longestCrossing({ cells, grid }) > LONGEST_CROSSING) {
      throw new DiagramFlawError(
        "a ship's way crosses land: show the sea it goes around by, or name the strait or canal it takes",
      );
    }

    const middles = cells.map((cell) => ({
      x: ((cell % grid.columns) + 1 / 2) * CELL,
      y: (Math.floor(cell / grid.columns) + 1 / 2) * CELL,
    }));

    return straighten({ grid, points: [from, ...middles, to] });
  });

  return legs
    .flatMap((leg, index) => (index === 0 ? leg : leg.slice(1)))
    .map(({ x, y }) => ({ x: x + within.x, y: y + within.y }));
}
