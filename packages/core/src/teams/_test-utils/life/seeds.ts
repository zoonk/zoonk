/** What every run of the suite lives. */
const LIVES = "360";

/** So many lives that each thing that can happen does in one of them. */
const ENOUGH = 120;

const { LIFE_FROM = "1", LIFE_PART = "1/1", LIFE_SEEDS, LIVES: count = LIVES } = process.env;
const [part = 1, parts = 1] = LIFE_PART.split("/").map(Number);

/**
 * `LIVES=1000 LIFE_FROM=5000` lives a thousand others, from that seed on, and `LIFE_SEEDS=7,93` only those.
 * `vitest.config.mts` runs the file in parts side by side, each with its own share of them.
 */
const all =
  LIFE_SEEDS?.split(",").map(Number) ??
  Array.from({ length: Number(count) }, (_, index) => Number(LIFE_FROM) + index);

export const seeds = all.filter((_, index) => index % parts === part - 1);

/** What isn't made from a seed is lived once, by the first part. */
export const isFirstPart = part === 1;
export const isEnough = all.length >= ENOUGH;

/** After every seed of a run. The first part goes on from here, until it lived twice what's enough. */
export const moreSeeds = Array.from(
  { length: Math.max(0, 2 * ENOUGH - seeds.length) },
  (_, index) => 1000 + index,
);
