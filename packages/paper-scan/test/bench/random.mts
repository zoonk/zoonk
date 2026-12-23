export type Random = {
  between: (low: number, high: number) => number;
  chance: (share: number) => boolean;
  normal: () => number;
  pick: <T>(list: readonly T[]) => T;
};

/** The same seed draws the same pictures on every machine. */
export function seededRandom(seed: number): Random {
  let state = (seed * 2_654_435_761) >>> 0;

  function next() {
    state = (state + 1_831_565_813) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  }

  return {
    between: (low, high) => low + (high - low) * next(),
    chance: (share) => next() < share,
    normal: () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next()),
    pick: (list) => list[Math.floor(next() * list.length)]!,
  };
}
