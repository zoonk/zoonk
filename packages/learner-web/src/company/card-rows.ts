const MOST_IN_ROW = 4;

/**
 * How many cards share each card's row on a computer, so every row is full: up to four, and the
 * fuller rows last, since cards get smaller further down a page, never larger.
 */
export function shareRows(count: number): number[] {
  const rows = Math.ceil(count / MOST_IN_ROW);

  return Array.from({ length: rows }, (_, row) => Math.floor((count + row) / rows)).flatMap(
    (size) => Array.from({ length: size }, () => size),
  );
}
