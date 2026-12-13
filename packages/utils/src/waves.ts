import { chunk } from "./chunk";

/**
 * Runs `run` on every item, `size` at a time: a wave starts when the one before it has ended, so
 * independent work runs together without holding more than `size` connections, transactions or
 * machines at once. Results keep the items' order. The first failure rejects and no later wave
 * starts; wrap `run` in `safeAsync` to finish every item whatever fails.
 */
export async function inWaves<Item, Result>(
  items: readonly Item[],
  size: number,
  run: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];

  for (const wave of chunk(items, size)) {
    // oxlint-disable-next-line no-await-in-loop -- Waiting for each wave is what bounds the work.
    results.push(...(await Promise.all(wave.map((item) => run(item)))));
  }

  return results;
}
