import { findRowEnd } from "./entry-row";

const MIN_PASSAGE_LENGTH = 8;

/** PDF text breaks lines and words, so a passage may lose a few words and still be the same one. */
const MIN_WORD_SHARE = 0.9;

export const WORD_PATTERN = /[\p{L}\p{N}]+/gu;
const NUMBER_PATTERN = /\d+(?:[.,]\d+)*/gu;

/** Normalized text that keeps the page's line breaks, a table row or a list item per line. */
function normalizeLines(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("­", "")
    .replaceAll(/[‘’´`]/gu, "'")
    .replaceAll(/[“”«»]/gu, '"')
    .replaceAll(/[‐‑‒–—]/gu, "-")
    .replaceAll(/-\s*\n\s*/gu, "")
    .replaceAll(/[^\S\n]+/gu, " ")
    .replaceAll(/\s*\n\s*/gu, "\n")
    .trim();
}

export function normalizeText(text: string): string {
  return normalizeLines(text).replaceAll("\n", " ");
}

function toWords(text: string): string[] {
  return text.match(WORD_PATTERN) ?? [];
}

function toNumbers(text: string): string[] {
  return text.match(NUMBER_PATTERN) ?? [];
}

type CheckedDocument = { normalized: string; numbers: Set<string>; words: Set<string> };

let lastChecked: { document: CheckedDocument; text: string } | null = null;

function checkedDocument(text: string): CheckedDocument {
  if (lastChecked?.text !== text) {
    const normalized = normalizeText(text);

    lastChecked = {
      document: {
        normalized,
        numbers: new Set(toNumbers(normalized)),
        words: new Set(toWords(normalized)),
      },
      text,
    };
  }

  return lastChecked.document;
}

function sharesWordsAndNumbers({
  document,
  passage,
}: {
  document: CheckedDocument;
  passage: string;
}): boolean {
  const passageWords = toWords(passage);

  if (!toNumbers(passage).every((number) => document.numbers.has(number))) {
    return false;
  }

  const found = passageWords.filter((word) => document.words.has(word)).length;

  return passageWords.length > 0 && found / passageWords.length >= MIN_WORD_SHARE;
}

/** A PDF's text layer can keep a space where a cell wrapped after a hyphen ("Problem- Solving"). */
function joinHyphenatedWords(text: string): string {
  return normalizeLines(text).replaceAll(/(?<=\p{L})- ?(?=\p{L})/gu, "");
}

/** A dash between two words ("Lumen—the") separates them; only a hyphen can join a wrapped word. */
const DASHES = /[–—]/gu;

function toWordLine(text: string): string {
  return ` ${toWords(joinHyphenatedWords(text.replaceAll(DASHES, " "))).join(" ")} `;
}

export function findNamesInDocument({
  names,
  text,
}: {
  names: readonly string[];
  text: string;
}): Set<string> {
  const document = toWordLine(text);

  return new Set(
    names.filter((name) => {
      const words = toWordLine(name);
      return words.trim().length > 0 && document.includes(words);
    }),
  );
}

function isLongEnough(normalizedPassage: string): boolean {
  return normalizedPassage.length >= MIN_PASSAGE_LENGTH;
}

export type Span = { end: number; start: number };
type NameAt = Span & { name: string };

function findNameAt({ name, text }: { name: string; text: string }): NameAt[] {
  const words = toWords(joinHyphenatedWords(name));

  if (words.length === 0) {
    return [];
  }

  const pattern = new RegExp(
    String.raw`(?<![\p{L}\p{N}])${words.join(String.raw`[^\p{L}\p{N}]+`)}(?![\p{L}\p{N}])`,
    "gu",
  );

  return [...text.matchAll(pattern)].map((match) => ({
    end: match.index + match[0].length,
    name,
    start: match.index,
  }));
}

function isInsideLonger(found: NameAt, all: readonly NameAt[]): boolean {
  return all.some(
    (other) =>
      other !== found &&
      other.start <= found.start &&
      found.end <= other.end &&
      other.end - other.start > found.end - found.start,
  );
}

/** `nameEnd` is where the name itself ends and `end` where its entry does, at the next name. */
export type PageName = NameAt & { nameEnd: number };

/**
 * Each name the page holds with what follows it up to the next name: a table row or a list item, the
 * way specifications print a heading and then its number. A name inside a longer one ("Algebra" in
 * "Advanced Algebra") doesn't start an entry.
 */
function splitAtNames({ names, page }: { names: readonly string[]; page: string }): PageName[] {
  const found = names.flatMap((name) => findNameAt({ name, text: page }));

  const cuts = found
    .filter((item) => !isInsideLonger(item, found))
    .toSorted((first, second) => first.start - second.start);

  return cuts.map((cut, index) => ({
    end: cuts[index + 1]?.start ?? page.length,
    name: cut.name,
    nameEnd: cut.end,
    start: cut.start,
  }));
}

const MAX_SKIPPED_WORDS = 8;
const MAX_ELLIPSIS_WORDS = 32;
const MAX_EXTRA_CHARACTERS = 240;

/**
 * Cells a quote may leave out between two it keeps, such as a domain's description and the skills it
 * tests, which can run to dozens of words. Few, since a nested table puts many rows on one line.
 */
const MAX_SKIPPED_CELLS = 2;
const MAX_SKIPPED_CELL_CHARACTERS = 1000;

/** `bars` counts the cell borders ("|") before the word. */
type WordAt = Span & { bars: number; word: string };

function toWordsAt(text: string): WordAt[] {
  const words: WordAt[] = [];
  let bars = 0;
  let last = 0;

  for (const match of text.matchAll(WORD_PATTERN)) {
    const end = match.index + match[0].length;
    bars += text.slice(last, match.index).split("|").length - 1;
    words.push({ bars, end, start: match.index, word: match[0] });
    last = end;
  }

  return words;
}

/**
 * Only adjacent words may wrap. What a quote leaves out sits on the line of the words around it: a
 * few words, or whole cells of a table row.
 */
function findPassageSpans({ page, passage }: { page: string; passage: string }): Span[] {
  const quote = joinHyphenatedWords(passage);
  const words = toWordsAt(quote);

  if (words.length === 0 || !isLongEnough(normalizeText(passage))) {
    return [];
  }

  const pageWords = toWordsAt(page);
  const maxLength = quote.length + MAX_EXTRA_CHARACTERS;

  const gaps = words.map(({ start }, index) =>
    quote.slice(words[index - 1]?.end ?? 0, start).includes("...")
      ? MAX_ELLIPSIS_WORDS
      : MAX_SKIPPED_WORDS,
  );

  const startsCell = (index: number) =>
    (pageWords[index]?.bars ?? 0) > (pageWords[index - 1]?.bars ?? 0);

  function matchFrom({ first, from }: { first: WordAt; from: number }): Span[] {
    if (first.word !== words[0]?.word) {
      return [];
    }

    let matched = 0;
    let last = from;
    let cellCharacters = 0;

    for (let index = from; index < pageWords.length; index += 1) {
      const at = pageWords[index];
      const previous = pageWords[last];

      if (!at || !previous) {
        return [];
      }

      const gapCharacters = at.start - previous.end;

      const isNear =
        index - last - 1 <= (gaps[matched] ?? 0) &&
        at.end - first.start - cellCharacters <= maxLength;

      const canSkipCells =
        startsCell(last + 1) &&
        at.bars - previous.bars <= MAX_SKIPPED_CELLS + 1 &&
        gapCharacters <= MAX_SKIPPED_CELL_CHARACTERS;

      if (!isNear && !canSkipCells) {
        return [];
      }

      if (at.word === words[matched]?.word && (isNear || startsCell(index))) {
        if (index - last > 1 && page.slice(previous.end, at.start).includes("\n")) {
          return [];
        }

        cellCharacters += isNear ? 0 : gapCharacters;
        matched += 1;
        last = index;

        if (matched === words.length) {
          return [{ end: at.end, start: first.start }];
        }
      }
    }

    return [];
  }

  return pageWords.flatMap((first, from) => matchFrom({ first, from }));
}

/**
 * The entries, normalized, that start inside a stretch of the page holding the passage, each a name
 * and the page's text after it up to the next name or the stretch's end. What sits beside a name is
 * read from the page, never from the quote, so a number the page prints beside another name can't
 * become this one's.
 */
export function findQuotedEntries({
  names,
  passage,
  text,
}: {
  names: readonly string[];
  passage: string;
  text: string;
}): { entry: string; name: string }[] {
  return findQuotedStretches({ names, passage, text }).stretches.flatMap((stretch) =>
    stretch.entries.map(({ entry, name }) => ({ entry, name })),
  );
}

/** Positions are in the stretch's `page`. */
export type QuotedEntry = PageName & {
  entry: string;
  leadStart: number;
  /**
   * Where the entry's own row ends on the page, whatever the quote holds: its next name, or the end
   * of its name's line, or of the next line when a wrapped line puts its number there.
   */
  rowEnd: number;
};

/**
 * The text before an entry on its own line, inside the stretch, when no other entry starts there:
 * where "12 questões de Linguagens" writes a name's number before it.
 */
function findLeadStart({ entry, page, span }: { entry: Span; page: string; span: Span }): number {
  const lineStart = page.lastIndexOf("\n", entry.start - 1) + 1;
  return Math.max(span.start, lineStart);
}

const NUMBER_BEFORE = /(?:\d+[.,])+$/u;
const NUMBER_AFTER = /^(?:[.,]\d+)+/u;

/** Longer than any count a page writes, so a long line isn't searched for each quote. */
const MAX_NUMBER_LENGTH = 24;

/** A quote that stops inside a number ("1" of "1.000") holds the whole number the page writes. */
function widenToNumbers({ page, span }: { page: string; span: Span }): Span {
  const startsWithDigit = /\d/u.test(page[span.start] ?? "");
  const endsWithDigit = /\d/u.test(page[span.end - 1] ?? "");
  const from = Math.max(0, span.start - MAX_NUMBER_LENGTH);
  const before = startsWithDigit ? NUMBER_BEFORE.exec(page.slice(from, span.start)) : null;

  const after = endsWithDigit
    ? NUMBER_AFTER.exec(page.slice(span.end, span.end + MAX_NUMBER_LENGTH))
    : null;

  return {
    end: span.end + (after?.[0].length ?? 0),
    start: span.start - (before?.[0].length ?? 0),
  };
}

export type QuotedStretch = { before: PageName[]; entries: QuotedEntry[] };

/**
 * Each stretch of the page that holds the passage, with its entries as `findQuotedEntries` reads
 * them, and the names the page holds before it, nearest last, so a table row is read under the
 * heading or title it sits under. `page` is the normalized text the positions point into, and
 * `names` every name it holds, in order.
 */
export function findQuotedStretches({
  names,
  passage,
  text,
}: {
  names: readonly string[];
  passage: string;
  text: string;
}): { names: PageName[]; page: string; stretches: QuotedStretch[] } {
  const page = joinHyphenatedWords(text);
  const spans = findPassageSpans({ page, passage }).map((span) => widenToNumbers({ page, span }));
  const all = spans.length > 0 ? splitAtNames({ names, page }) : [];

  const stretches = spans.map((span) => {
    const inside = all.filter((entry) => span.start <= entry.start && entry.start < span.end);

    return {
      before: all.filter((entry) => entry.start < span.start),
      entries: inside.map((entry, index) => {
        const leadStart = findLeadStart({ entry, page, span });
        const previous = inside[index - 1];
        const isFirstOnLine = !previous || previous.start < leadStart;
        const end = Math.min(entry.end, span.end);

        return {
          ...entry,
          end,
          entry: page.slice(entry.start, end),
          leadStart: isFirstOnLine ? leadStart : entry.start,
          rowEnd: findRowEnd({ entry, page }),
        };
      }),
    };
  });

  return { names: all, page, stretches };
}

function toNumberPattern(value: number): RegExp {
  const written = String(value).replace(".", "[.,]");
  return new RegExp(`(?<![\\d.,])${written}(?:[.,]00?)?(?![\\d]|[.,]\\d)`, "gu");
}

export function findStatedNumbers({ text, value }: { text: string; value: number }): Span[] {
  return [...text.matchAll(toNumberPattern(value))].map((match) => ({
    end: match.index + match[0].length,
    start: match.index,
  }));
}

/** The page writes the number on its own, maybe with a decimal comma or cents ("28,00" for 28, never "1.000" for 1). */
export function statesNumber({ passage, value }: { passage: string; value: number }): boolean {
  return findStatedNumbers({ text: passage, value }).length > 0;
}

/**
 * Word for word after normalizing, for claims a near match could fake (a date, a release's name):
 * the word-share fallback of `isPassageInDocument` would pass a passage with one word swapped.
 */
export function isPassageExactlyInDocument({
  passage,
  text,
}: {
  passage: string;
  text: string;
}): boolean {
  const normalizedPassage = normalizeText(passage);

  return (
    isLongEnough(normalizedPassage) && checkedDocument(text).normalized.includes(normalizedPassage)
  );
}

export function isPassageInDocument({ passage, text }: { passage: string; text: string }): boolean {
  const normalizedPassage = normalizeText(passage);

  return (
    isPassageExactlyInDocument({ passage, text }) ||
    (isLongEnough(normalizedPassage) &&
      sharesWordsAndNumbers({ document: checkedDocument(text), passage: normalizedPassage }))
  );
}
