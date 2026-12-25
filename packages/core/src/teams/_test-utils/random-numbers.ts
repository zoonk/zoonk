/** Lehmer's generator: the same numbers for the same seed, on any machine. */
const FACTOR = 48_271;
const LARGEST = 2_147_483_647;
const WARM_UP = 5;

export function makeRandom(seed: number) {
  let state = seed;

  const next = () => {
    state = (state * FACTOR) % LARGEST;
    return state / LARGEST;
  };

  // The first ones of two seeds side by side are close to each other.
  Array.from({ length: WARM_UP }, next);

  const between = ({ from, to }: { from: number; to: number }) =>
    from + Math.floor(next() * (to - from + 1));

  function pick<T>(options: readonly [T, ...T[]]): T {
    return options[between({ from: 0, to: options.length - 1 })] ?? options[0];
  }

  return { between, pick };
}

export type Random = ReturnType<typeof makeRandom>;
