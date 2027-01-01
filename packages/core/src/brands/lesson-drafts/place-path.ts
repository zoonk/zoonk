const BETWEEN = /\s*[>›→]\s*/u;
const SEPARATOR = " > ";

/** “Settings > Billing”, the way help pages write where something is, as its names. */
export const readPlacePath = (path: string): string[] =>
  path
    .split(BETWEEN)
    .map((name) => name.trim())
    .filter(Boolean);

export const writePlacePath = (names: readonly string[]): string => names.join(SEPARATOR);
