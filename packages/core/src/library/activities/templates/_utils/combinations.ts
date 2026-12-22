import { issue } from "./template-helpers";

export const MAX_COMBINATIONS = 4096;

export function combinations<T>(sets: readonly (readonly T[])[]): T[][] | null {
  if (sets.some((set) => set.length === 0)) {
    return [];
  }

  if (sets.reduce((size, set) => size * set.length, 1) > MAX_COMBINATIONS) {
    return null;
  }

  return sets.reduce<T[][]>(
    (rows, set) => rows.flatMap((row) => set.map((item) => [...row, item])),
    [[]],
  );
}

export function inactiveControls(
  controls: { name: string; values: readonly unknown[] }[],
  results: readonly unknown[],
) {
  let stride = 1;

  return controls.toReversed().flatMap(({ name, values }) => {
    const offset = stride;
    stride *= values.length;

    const changes = results.some(
      (result, index) => index % stride >= offset && result !== results[index - offset],
    );

    return changes
      ? []
      : [issue("missingInteraction", "fields", `Control "${name}" changes nothing`)];
  });
}
