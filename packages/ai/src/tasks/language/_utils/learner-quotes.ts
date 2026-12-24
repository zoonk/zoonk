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
export function findOnWordEdges(line: string, needle: string, from = 0): number {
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

/**
 * The learner's own words a review quotes, copied from what they said with their spelling, whatever case, accents or
 * punctuation the model used; null when they never said them word for word.
 */
function learnerExcerpt({ learnerLines, said }: { learnerLines: FoldedLine[]; said: string }) {
  const needle = quoteKey(said);

  if (needle === "") {
    return null;
  }

  for (const line of learnerLines) {
    const index = findOnWordEdges(line.text, needle);

    if (index !== -1) {
      return withEdgePunctuation({
        end: line.ends[index + needle.length - 1] ?? line.source.length,
        said,
        source: line.source,
        start: line.starts[index] ?? 0,
      });
    }
  }

  return null;
}

/**
 * Each of the learner's lines, then all of them joined: speech recognition splits one sentence over lines, sometimes
 * around a short reply of the character's, so a quote may run across them.
 */
function foldLearnerLines(turns: readonly ConversationTurn[]): FoldedLine[] {
  const lines = turns.filter((turn) => turn.speaker === "learner").map((turn) => turn.text);
  return [...lines, lines.join(" ")].map((line) => fold(line));
}

type Occurrence = { better: string; said: string };

type CheckedReview = {
  corrections: { occurrences: Occurrence[]; why: string }[];
  pronunciation: { heard: string }[];
  strength: string | null;
};

/**
 * Keeps only what the learner really said: each quote is copied back from their lines with their own spelling, and one
 * they never said is dropped, with the correction it leaves empty.
 */
export function checkLearnerQuotes<TReview extends CheckedReview>({
  review,
  turns,
}: {
  review: TReview;
  turns: readonly ConversationTurn[];
}): TReview {
  const learnerLines = foldLearnerLines(turns);
  const excerpt = (said: string) => learnerExcerpt({ learnerLines, said });

  const corrections = review.corrections
    .map((correction) => ({
      ...correction,
      occurrences: correction.occurrences.flatMap((occurrence) => {
        const said = excerpt(occurrence.said);
        return said === null ? [] : [{ ...occurrence, said }];
      }),
    }))
    .filter((correction) => correction.occurrences.length > 0);

  const pronunciation = review.pronunciation.flatMap((item) => {
    const heard = excerpt(item.heard);
    return heard === null ? [] : [{ ...item, heard }];
  });

  return {
    ...review,
    corrections,
    pronunciation,
    strength: review.strength === null ? null : excerpt(review.strength),
  };
}
