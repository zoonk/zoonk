const THINNEST = 2;
const THICKEST = 12;

/**
 * How thick to draw each string, wide enough apart to tell from across a table. A lower string is a
 * thicker one, wherever it lies: a ukulele's thickest is its third.
 */
export function stringWidths(openMidis: readonly number[]): number[] {
  const highest = Math.max(...openMidis);
  const span = Math.max(1, highest - Math.min(...openMidis));
  return openMidis.map((midi) => THINNEST + ((highest - midi) / span) * (THICKEST - THINNEST));
}
