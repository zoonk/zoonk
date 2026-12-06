import { removeAccents } from "@zoonk/utils/string";
import { type ConversationTurn } from "./conversation-transcript";

/** The privacy page promises a few of their phrases: this many distinct ones across the feedback. */
const MAX_LEARNER_QUOTES = 4;

const WORD_CHARACTER = /[\p{L}\p{N}']/u;

/** Scripts written without spaces between words, where an attempt can start or end mid-run. */
const UNSPACED_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

export type MissedGoalNote = { better: string; label: string; said: string | null; why: string };

type CheckedFeedback = {
  improve: { said: string } | null;
  missedGoals: MissedGoalNote[];
  wentWell: string[];
};

type Kept = { labels: Set<string>; notes: MissedGoalNote[]; quotes: Set<string> };

/** A line folded for matching (no case, accents or punctuation), each folded unit pointing back to its source span. */
type FoldedLine = { ends: number[]; source: string; starts: number[]; text: string };

function fold(line: string): FoldedLine {
  const source = line.normalize("NFC");
  const folded: FoldedLine = { ends: [], source, starts: [], text: "" };
  let offset = 0;

  for (const character of source) {
    const piece = WORD_CHARACTER.test(character) ? removeAccents(character).toLowerCase() : " ";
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

/**
 * The learner's own words a note quotes, copied from one of their lines with their spelling, whatever case, accents or
 * punctuation the model used; null when no learner line holds them word for word.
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

function keepNote({
  kept,
  learnerLines,
  missed,
  note,
}: {
  kept: Kept;
  learnerLines: FoldedLine[];
  missed: Set<string>;
  note: MissedGoalNote;
}): Kept {
  if (!missed.has(note.label) || kept.labels.has(note.label)) {
    return kept;
  }

  const said = note.said ? learnerExcerpt({ learnerLines, said: note.said }) : null;
  const key = said === null ? null : quoteKey(said);
  const fits = key !== null && (kept.quotes.has(key) || kept.quotes.size < MAX_LEARNER_QUOTES);

  return {
    labels: new Set([...kept.labels, note.label]),
    notes: [...kept.notes, { ...note, said: fits ? said : null }],
    quotes: fits ? new Set([...kept.quotes, key]) : kept.quotes,
  };
}

/** The phrases that went well, cut where they'd pass the quote budget after the fix's phrase. */
function keepWentWell(wentWell: readonly string[], quotes: Set<string>): string[] {
  return wentWell.filter((phrase) => {
    const key = quoteKey(phrase);

    if (key === "" || quotes.has(key)) {
      return true;
    }

    if (quotes.size >= MAX_LEARNER_QUOTES) {
      return false;
    }

    quotes.add(key);
    return true;
  });
}

/**
 * Keeps the learner's phrases to the quote budget across the feedback: the fix's phrase first, then what went well, both
 * shown on the result, then one note per goal the learner missed, whose `said` is the learner's own words from one line
 * and gives up its quote first.
 */
export function checkMissedGoalNotes<TFeedback extends CheckedFeedback>({
  feedback,
  objectives,
  objectivesMet,
  turns,
}: {
  feedback: TFeedback;
  objectives: readonly string[];
  objectivesMet: readonly string[];
  turns: readonly ConversationTurn[];
}): TFeedback {
  const met = new Set(objectivesMet);
  const missed = new Set(objectives.filter((label) => !met.has(label)));

  const learnerLines = turns
    .filter((turn) => turn.speaker === "learner")
    .map((turn) => fold(turn.text));

  const fix = feedback.improve ? quoteKey(feedback.improve.said) : "";
  const quotes = new Set(fix === "" ? [] : [fix]);
  const wentWell = keepWentWell(feedback.wentWell, quotes);

  const kept = feedback.missedGoals.reduce<Kept>(
    (state, note) => keepNote({ kept: state, learnerLines, missed, note }),
    { labels: new Set(), notes: [], quotes },
  );

  return { ...feedback, missedGoals: kept.notes, wentWell };
}
