/**
 * What somebody typed on one page, for the next one to open with. It never goes in an address, and it's gone once
 * the page is loaded again.
 */
const carried = { words: "" };

export function carryNeed(words: string): void {
  carried.words = words;
}

export function readCarriedNeed(): string {
  return carried.words;
}
