const NUMBER = /\d+(?:[.,:]\d+)*/gu;

function escapePattern(word: string): string {
  return word.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);
}

/**
 * The page's own words a model copied, exactly as the page has them. A line that broke, a doubled space or another
 * shape of quotation mark doesn't matter, and anything else does: null when the page never says it.
 */
export function findOnPage({ page, words }: { page: string; words: string }): string | null {
  const parts = words.trim().split(/\s+/u).filter(Boolean);

  if (parts.length === 0) {
    return null;
  }

  const pattern = parts
    .map((part) =>
      escapePattern(part)
        .replaceAll(/["“”„«»]/gu, `["“”„«»]`)
        .replaceAll(/['’‘]/gu, `['’‘]`),
    )
    .join(String.raw`\s+`);

  return new RegExp(pattern, "iu").exec(page)?.[0] ?? null;
}

/** Every number in a text, once each, as written: "30", "2,000", "9:30". */
export function listNumbers(text: string): string[] {
  return [...new Set([...text.matchAll(NUMBER)].map(([number]) => number))];
}

function toDigits(number: string): string {
  return number.replaceAll(/\D/gu, "");
}

/** The numbers of a rule that a lesson never says. A thousands mark may differ from one language to another. */
export function findUnsaidNumbers({ lesson, rule }: { lesson: string; rule: string }): string[] {
  const said = new Set(listNumbers(lesson).map((number) => toDigits(number)));
  return listNumbers(rule).filter((number) => !said.has(toDigits(number)));
}
