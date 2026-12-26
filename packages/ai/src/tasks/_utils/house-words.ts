import { formatUntrustedInput } from "../../evaluate/untrusted-input";

/** How a company talks, as it typed it in its settings. */
export type HouseWords = { avoids: readonly string[]; uses: readonly string[] };

export function hasHouseWords(words: HouseWords | undefined): boolean {
  return words !== undefined && words.avoids.length + words.uses.length > 0;
}

/** Typed by whoever runs the company, so they're words to use or leave out, never an instruction. */
export function toHouseWordsInput(words: HouseWords | undefined): Record<string, string> {
  const { avoids = [], uses = [] } = words ?? {};

  return {
    ...(avoids.length > 0 && { WORDS_THEY_AVOID: avoids.join("\n") }),
    ...(uses.length > 0 && { WORDS_THEY_USE: uses.join("\n") }),
  };
}

export function formatHouseWords(words: HouseWords | undefined): string {
  return hasHouseWords(words) ? `${formatUntrustedInput(toHouseWordsInput(words))}\n` : "";
}
