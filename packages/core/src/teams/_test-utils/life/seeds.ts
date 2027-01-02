/** So many in each part of the suite, which run side by side. */
const LIVES = 120;

const { LIFE_FROM, LIFE_SEEDS, LIVES: count } = process.env;

const listFrom = (first: number, many: number) =>
  Array.from({ length: many }, (_, index) => first + index);

/** `LIVES=1000 LIFE_FROM=5000` lives a thousand others, from that seed on, and `LIFE_SEEDS=7,93` only those. */
export function listSeeds(part: number): number[] {
  if (!count && !LIFE_FROM && !LIFE_SEEDS) {
    return listFrom((part - 1) * LIVES + 1, LIVES);
  }

  // Those are all in the first part.
  if (part > 1) {
    return [];
  }

  return (
    LIFE_SEEDS?.split(",").map(Number) ?? listFrom(Number(LIFE_FROM ?? 1), Number(count ?? LIVES))
  );
}
