import { removeAccents } from "@zoonk/utils/string";
import { type ConversationTurn } from "./conversation-transcript";

const WORD_CHARACTER = /[\p{L}\p{N}']/u;

/** A phone's keyboard types curly apostrophes and a model writes straight ones: "l’anno" is "l'anno". */
const APOSTROPHES = /[’ʼ‘]/u;

/** Scripts written without spaces between words, where an attempt can start or end mid-run. */
const UNSPACED_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/** A line folded for matching (no case, accents or punctuation), each folded unit pointing back to its source span. */
type FoldedLine = { ends: number[]; source: string; starts: number[]; text: string };

function fold(line: string): FoldedLine {
  const source = line.normalize("NFC");
  const folded: FoldedLine = { ends: [], source, starts: [], text: "" };
  let offset = 0;

  for (const character of source) {
    const letter = APOSTROPHES.test(character) ? "'" : character;
    const piece = WORD_CHARACTER.test(letter) ? removeAccents(letter).toLowerCase() : " ";
    const repeatsSpace = piece === " " && (folded.text === "" || folded.text.endsWith(" "));

    if (!repeatsSpace) {
      const end = offset + character.length;

      folded.text += piece;
      folded.starts.push(...Array.from<number>({ length: piece.length }).fill(offset));
      folded.ends.push(...Array.from<number>({ length: piece.length }).fill(end));
    }

    offset += character.length;
  }

  return folded;
}

function joinsWord(outside: string | undefined, inside: string | undefined): boolean {
  return (
    outside !== undefined &&
    inside !== undefined &&
    WORD_CHARACTER.test(outside) &&
    WORD_CHARACTER.test(inside) &&
    !UNSPACED_SCRIPT.test(outside) &&
    !UNSPACED_SCRIPT.test(inside)
  );
}

/** Where `needle` sits in `line` on word edges (any edge in a script without spaces), or -1. */
function findOnWordEdges(line: string, needle: string, from = 0): number {
  const index = line.indexOf(needle, from);

  if (index === -1) {
    return -1;
  }

  const end = index + needle.length;

  if (joinsWord(line[index - 1], needle[0]) || joinsWord(line[end], needle.at(-1))) {
    return findOnWordEdges(line, needle, index + 1);
  }

  return index;
}

function quoteKey(text: string): string {
  return fold(text).text.trim();
}

function isPunctuation(character: string | undefined): character is string {
  return character !== undefined && !WORD_CHARACTER.test(character) && !/\s/u.test(character);
}

/** The learner's span, taking the punctuation around it ("¿…?") where the quote has punctuation there too. */
function withEdgePunctuation({
  end,
  said,
  source,
  start,
}: {
  end: number;
  said: string;
  source: string;
  start: number;
}): string {
  let from = start;
  let to = end;

  if (isPunctuation(said.trim()[0])) {
    while (isPunctuation(source[from - 1])) {
      from -= 1;
    }
  }

  if (isPunctuation(said.trim().at(-1))) {
    while (isPunctuation(source[to])) {
      to += 1;
    }
  }

  return source.slice(from, to);
}

type Range = { end: number; start: number };

/** A learner's line in what they said, under its number in the transcript the review read. */
export type LearnerLine = Range & { number: number };

/**
 * The learner's lines joined, since speech recognition splits one sentence over lines, sometimes around a short reply
 * of the character's. `places` is everywhere they said a quote, whatever case, accents or punctuation it has.
 */
export function readLearnerLines(turns: readonly ConversationTurn[]) {
  const texts = turns.flatMap((turn, index) =>
    turn.speaker === "learner" ? [{ number: index + 1, text: turn.text.normalize("NFC") }] : [],
  );

  const lines = texts.map(({ number, text }, index): LearnerLine => {
    const start = texts.slice(0, index).reduce((length, line) => length + line.text.length + 1, 0);
    return { end: start + text.length, number, start };
  });

  const said = fold(texts.map(({ text }) => text).join(" "));

  function placesFrom(needle: string, from: number): Range[] {
    const index = findOnWordEdges(said.text, needle, from);

    if (index === -1) {
      return [];
    }

    const last = index + needle.length;
    const end = said.ends[last - 1] ?? said.source.length;
    return [{ end, start: said.starts[index] ?? 0 }, ...placesFrom(needle, last)];
  }

  return {
    lines,
    places: (quote: string): Range[] => {
      const needle = quoteKey(quote);
      return needle === "" ? [] : placesFrom(needle, 0);
    },
    said: said.source,
  };
}

function startsIn({ end, start }: Range, place: Range): boolean {
  return place.start >= start && place.start < end;
}

type Occurrence = { better: string; line?: number | null; said: string };

type CheckedReview<TOccurrence> = {
  corrections: { occurrences: TOccurrence[]; why: string }[];
  pronunciation: { heard: string }[];
  strength: string | null;
};

/**
 * Keeps only what the learner really said: each quote is copied back from their lines with their own spelling, and one
 * they never said is dropped, with the correction it leaves empty. `line` is where the quote is, or null when they said
 * those words on several lines and not on the one named.
 */
export function checkLearnerQuotes<
  TOccurrence extends Occurrence,
  TReview extends CheckedReview<TOccurrence>,
>({ review, turns }: { review: TReview; turns: readonly ConversationTurn[] }) {
  const { lines, places, said: source } = readLearnerLines(turns);

  function find(said: string, named?: number | null) {
    const found = places(said);
    const line = lines.find(({ number }) => number === named);
    const there = line && found.find((place) => startsIn(line, place));
    const place = there ?? found[0];

    if (!place) {
      return null;
    }

    const only = there ?? (found.length === 1 ? place : null);

    return {
      line: (only && lines.find((candidate) => startsIn(candidate, only))?.number) ?? null,
      said: withEdgePunctuation({ ...place, said, source }),
    };
  }

  const corrections = review.corrections
    .map((correction) => ({
      ...correction,
      occurrences: correction.occurrences.flatMap((occurrence) => {
        const found = find(occurrence.said, occurrence.line);
        return found ? [{ ...occurrence, ...found }] : [];
      }),
    }))
    .filter((correction) => correction.occurrences.length > 0);

  const pronunciation = review.pronunciation.flatMap((item) => {
    const found = find(item.heard);
    return found ? [{ ...item, heard: found.said }] : [];
  });

  return {
    ...review,
    corrections,
    pronunciation,
    strength: (review.strength && find(review.strength)?.said) ?? null,
  };
}
