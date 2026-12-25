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

function withoutPlaces(text: string): string {
  return PLACES.reduce((rest, place) => rest.replaceAll(place, " "), text);
}

export function listNumbers(text: string): string[] {
  return [...new Set([...withoutPlaces(text).matchAll(NUMBER)].map(([number]) => number))];
}

const HOURS_IN_DAY = 24;
const HALF_A_DAY = 12;
const MILLION = 1_000_000;
const TEN_THOUSAND = 10_000;
const HUNDRED_MILLION = 100_000_000;
/** As far as anything beside a number says what it counts. */
const BESIDE = 12;

/** The clock of 12 hours says which half of the day it means. */
const HALF_DAY_BEFORE = /(?:午前|午後|오전|오후)\s*$/u;
const HALF_DAY_AFTER = /^\s*[ap]\.?\s?m\b/iu;

/** Japanese and Korean count in ten thousands: "2万" is 20,000. */
const SCALES = [
  [/^\s*(?:万|만)/u, TEN_THOUSAND],
  [/^\s*(?:億|억)/u, HUNDRED_MILLION],
  [/^\s*(?:mill?i?[oó]|milh|mily|mln|mio\b)/iu, MILLION],
] as const;

/** "17h30" is "17:30", and the space in "2 000" only groups its digits, as in French and Polish. */
function joinNumbers(text: string): string {
  return text
    .replaceAll(
      /(?<!\d)(?<hours>\d{1,2})\s?(?:h|時|시)\s?(?<minutes>\d{2})(?!\d)/gu,
      "$<hours>:$<minutes>",
    )
    .replaceAll(/(?<![\d.,:])\d{1,3}(?:\s\d{3})+(?!\d)/gu, (number) =>
      number.replaceAll(/\s/gu, ""),
    );
}

/** "2,000.00", "2.000" and "2000" are one number, and so are "9:00" and "9", or "02" and "2". */
function toDigits(number: string): string {
  return number
    .replace(/[.,:]00$/u, "")
    .replace(/^0+(?=\d)/u, "")
    .replaceAll(/\D/gu, "");
}

type Written = { after: string; before: string; number: string };

/** The same time by the other clock: "17" for "5 pm", and "930" for "21:30". */
function listOtherClock({ after, before, number }: Written): string[] {
  const time = /^(?<hours>\d{1,2})(?:[.:](?<minutes>\d{2}))?$/u.exec(number)?.groups;

  const isTime = number.includes(":") || HALF_DAY_BEFORE.test(before) || HALF_DAY_AFTER.test(after);

  return time && isTime
    ? [toDigits(`${(Number(time.hours) + HALF_A_DAY) % HOURS_IN_DAY}:${time.minutes ?? "00"}`)]
    : [];
}

function listScaled({ after, number }: Written): string[] {
  const amount = Number(number.replaceAll(/[.,](?=\d{3})/gu, "").replace(",", "."));

  return SCALES.flatMap(([unit, scale]) =>
    unit.test(after) ? [String(Math.round(amount * scale))] : [],
  );
}

/** Each number of a text, with every way a text in another language can write it. */
function listValues(text: string): { number: string; values: string[] }[] {
  return [...text.matchAll(NUMBER)].map(({ 0: number, index }) => {
    const end = index + number.length;

    const written = {
      after: text.slice(end, end + BESIDE),
      before: text.slice(Math.max(0, index - BESIDE), index),
      number,
    };

    return {
      number,
      values: [toDigits(number), ...listOtherClock(written), ...listScaled(written)],
    };
  });
}

/** The numbers of a rule that a lesson doesn't say. The two can be in different languages. */
export function findUnsaidNumbers({ lesson, rule }: { lesson: string; rule: string }): string[] {
  const said = new Set(
    [lesson, joinNumbers(lesson)].flatMap((text) =>
      listValues(text).flatMap(({ values }) => values),
    ),
  );

  const [asWritten = [], joined = []] = [withoutPlaces(rule), joinNumbers(withoutPlaces(rule))].map(
    (text) =>
      listValues(text).flatMap(({ number, values }) =>
        values.some((value) => said.has(value)) ? [] : [number],
      ),
  );

  return [...new Set(asWritten.length < joined.length ? asWritten : joined)];
}
