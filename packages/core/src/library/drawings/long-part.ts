import { type DrawingArea } from "./drawing-contract";

const LONG = 2.6;

/** Beside its name a picture this wide would be a sliver, so it gets a row of its own. */
export function areLong(parts: readonly DrawingArea[]): boolean {
  return parts.length > 0 && parts.every(({ height, width }) => width / height >= LONG);
}
