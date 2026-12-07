export function sumKnown(
  values: readonly (number | null)[],
  empty: number | null = null,
): number | null {
  if (values.length === 0) {
    return empty;
  }

  return values.every((value) => value !== null)
    ? values.reduce((sum, value) => sum + value, 0)
    : null;
}
