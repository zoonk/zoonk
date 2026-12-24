const NUMBER = /\d+(?:[.,:]\d+)*/gu;

const NEAR_COPY = 0.8;

/** Below this, one other word is another rule: "Call Leo" isn't "Call Maya". */
const NEAR_COPY_WORDS = 5;

/** Numbers that say where a rule is written, never what it says: "4.8.10", "(2)", "§ 260.6", "art. 5". */
const PLACES = [
  /^\s*(?:\(\d+\)|\d+[.)](?=\s))/gmu,
  /\d+\s+cfr(?:\s+part)?\s+\d+(?:\.\d+)*(?:\([\da-z]+\))*/giu,
  /(?<![\d.,])\d{1,3}(?:\.\d{1,2}){2,}(?![\d.,]*\d)/gu,
  /\([a-z]\)(?:\([\da-z]+\))+/giu,
  /(?:§+|\b(?:art|arts|article|artigo|artículo|artikel|section|sections|seção|sección|paragraph|parágrafo|clause|cláusula|annex|anexo|appendix|rdc|lei|nº|n\.º))\.?\s*\d+(?:[./]\d+)*(?:\([\da-z]+\))*/giu,
] as const;

function escapePattern(word: string): string {
  return word.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);
}

/** "No" isn't said by "Now". A language written without spaces has no such ends. */
const WORD_START = /^[\p{Script=Latin}\p{N}]/u;
const WORD_END = /[\p{Script=Latin}\p{N}]$/u;

function findExactly({ page, words }: { page: string; words: string }): string | null {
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

  const start = WORD_START.test(parts[0] ?? "") ? String.raw`(?<![\p{Script=Latin}\p{N}])` : "";
  const end = WORD_END.test(parts.at(-1) ?? "") ? String.raw`(?![\p{Script=Latin}\p{N}])` : "";

  return new RegExp(`${start}${pattern}${end}`, "iu").exec(page)?.[0] ?? null;
}

function toTokens(text: string) {
  return [...text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((match) => ({
    end: match.index + match[0].length,
    start: match.index,
    word: match[0].toLowerCase(),
  }));
}

function countTokens(tokens: readonly { word: string }[]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const { word } of tokens) {
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }

  return counts;
}

function findNearCopy({ page, words }: { page: string; words: string }): string | null {
  const copied = toTokens(words);
  const onPage = toTokens(page);

  if (copied.length < NEAR_COPY_WORDS) {
    return null;
  }

  const wanted = countTokens(copied);
  const numbers = copied.filter(({ word }) => /\d/u.test(word));

  const [closest] = onPage
    .map((_, start) => onPage.slice(start, start + copied.length))
    .filter(([first]) => first && wanted.has(first.word))
    .map((stretch) => {
      const there = countTokens(stretch);

      const shared = [...wanted].reduce(
        (sum, [word, count]) => sum + Math.min(count, there.get(word) ?? 0),
        0,
      );

      return { isWhole: numbers.every(({ word }) => there.has(word)), shared, stretch };
    })
    .filter(({ isWhole, shared }) => isWhole && shared >= copied.length * NEAR_COPY)
    .toSorted((one, other) => other.shared - one.shared);

  const [first, last] = [closest?.stretch[0], closest?.stretch.at(-1)];
  return first && last ? page.slice(first.start, last.end) : null;
}

/** Null when the page never says them, even with a slip in a long sentence. */
export function findOnPage(copy: { page: string; words: string }): string | null {
  return findExactly(copy) ?? findNearCopy(copy);
}

/** Between two places of a page that one quote joins. */
export const GAP = " … ";

const JOINED_AT = /(?<=[.!?])\s+|(?<=[。！？])|\s*…\s*|\n+/u;

/** A slip is forgiven inside a line, never from a question into the answer after it. */
function findSentence({ page, words }: { page: string; words: string }): string[] {
  const exact = findExactly({ page, words });

  if (exact) {
    return [exact];
  }

  return page
    .split("\n")
    .flatMap((line) => findNearCopy({ page: line, words }) ?? [])
    .slice(0, 1);
}

/**
 * A rule can take two screens, one for its exception. A quote that joins them is looked for sentence by
 * sentence, and it's nowhere unless each one is there.
 */
function findParts({ page, words }: { page: string; words: string }): string[] {
  const whole = findExactly({ page, words });

  if (whole) {
    return [whole];
  }

  const sentences = words.split(JOINED_AT).filter(Boolean);
  const found = sentences.flatMap((sentence) => findSentence({ page, words: sentence }));
  return found.length === sentences.length ? found : [];
}

function isWrongAnswer(line: string): boolean {
  return line.startsWith("✗");
}

function toSentences(text: string): string[] {
  return text
    .split(JOINED_AT)
    .map((sentence) =>
      toTokens(sentence)
        .map(({ word }) => word)
        .join(" "),
    )
    .filter(Boolean);
}

/** "No" after a question, when the lesson calls that one wrong and says it nowhere else. */
function quotesWrongAnswer({ page, words }: { page: string; words: string }): boolean {
  const lines = page.split("\n");
  const wrong = new Set(toSentences(lines.filter((line) => isWrongAnswer(line)).join("\n")));
  const said = new Set(toSentences(lines.filter((line) => !isWrongAnswer(line)).join("\n")));
  return toSentences(words).some((sentence) => wrong.has(sentence) && !said.has(sentence));
}

/** False once a page stopped teaching any part of a quote. What it calls wrong teaches nothing. */
export function stillTeaches({ page, words }: { page: string; words: string }): boolean {
  const taught = page
    .split("\n")
    .filter((line) => !isWrongAnswer(line))
    .join("\n");

  return words.split(GAP).every((part) => findExactly({ page: taught, words: part }) !== null);
}

/** The page's own words for a quote, or null when it doesn't teach them. */
export function findTaughtWords(copy: { page: string; words: string }): string | null {
  const { page } = copy;

  if (quotesWrongAnswer(copy)) {
    return null;
  }

  const words = findParts(copy)
    .map((part) => part.replace(/^✓\s*/u, ""))
    .join(GAP);

  return words && stillTeaches({ page, words }) ? words : null;
}

export function listNumbers(text: string): string[] {
  const rule = PLACES.reduce((rest, place) => rest.replaceAll(place, " "), text);
  return [...new Set([...rule.matchAll(NUMBER)].map(([number]) => number))];
}

/** "2,000.00", "2.000" and "2000" are one number, and so are "9:00" and "9". */
function toDigits(number: string): string {
  return number.replace(/[.,:]00$/u, "").replaceAll(/\D/gu, "");
}

export function findUnsaidNumbers({ lesson, rule }: { lesson: string; rule: string }): string[] {
  const said = new Set([...lesson.matchAll(NUMBER)].map(([number]) => toDigits(number)));
  return listNumbers(rule).filter((number) => !said.has(toDigits(number)));
}
