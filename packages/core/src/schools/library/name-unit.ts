/** What a teacher would read over a shelf, and not a standard's own sentence. */
const LONGEST = 48;
const MOST_WORDS = 7;

/** "Proportionality. The student applies…" says its name before its first sentence ends. */
function toShortName(words: string): string | null {
  const [first = ""] = words.split(/[.:] /u, 1);
  const name = first.trim().replace(/[.:]$/u, "");
  const isShort = name.length <= LONGEST && name.split(/\s+/u).length <= MOST_WORDS;
  return name && isShort ? name : null;
}

/**
 * The unit a topic sits in: the nearest thing over it with a name short enough to say aloud. Null when a curriculum
 * only has sentences there, and then its topics have no name over them.
 */
export function nameUnit(above: readonly string[]): string | null {
  return above.map((words) => toShortName(words)).find((name) => name !== null) ?? null;
}
