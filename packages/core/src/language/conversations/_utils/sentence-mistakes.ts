import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { readLearnerLines } from "@zoonk/ai/tasks/language/_utils/learner-quotes";
import { z } from "zod";
import { SHOWN_BLANK } from "../../../lesson-player/_utils/step-question";
import { type ConversationTurn } from "../../../live-calls/conversation-turn-contract";
import { type CallFeedback } from "../conversation-contract";

/** More choices than this read as a list to compare, not a reply to pick. */
const MAX_WRONG_REPLIES = 3;

const FULL_LINE_WORDS = 3;
const ENDING = /[.?!…。？！؟।]+$/u;
const OPENING = /^[¿¡]/u;
const OPENING_BEFORE = /[¿¡]+$/u;
const ENDING_NEXT = /^[.?!…。？！؟।]+/u;
const QUESTION = /[?？؟]\s*$/u;
const GAP = /\.{2,}|…/u;

export const sentenceMistakeSchema = z.object({
  answer: z.string(),
  context: z.string().optional(),
  correctAnswer: z.string(),
  explanation: z.string(),
  options: z.array(z.object({ isCorrect: z.boolean(), reason: z.string(), text: z.string() })),
  question: z.string(),
});

export type SentenceMistake = z.infer<typeof sentenceMistakeSchema>;

type Range = { end: number; start: number };

/** `why` is null for a word speech recognition misheard: it's put right, but it was no mistake. */
type Fix = Range & { better: string; why: string | null };

/** `turn` is the character's turn it answers, the same for every sentence of one reply. */
type Sentence = Range & { question: string; turn: number };

/** `line` is null when the review doesn't say, or can't tell, which line the quote is on. */
type Quote = { better: string; line: number | null; quote: string; why: string | null };

type PlacedCorrection = Omit<CallFeedback["corrections"][number], "occurrences"> & {
  occurrences: { better: string; line: number | null; said: string }[];
};

type Call = {
  /** The language the call was in. */
  language: string;
  openingLine: string;
  turns: readonly ConversationTurn[];
};

function overlaps(left: Range, right: Range): boolean {
  return left.start < right.end && right.start < left.end;
}

/** "Mm", "Ah, okay": the character listening, not saying something to answer. */
function isListening(text: string, language: string): boolean {
  const words = new Intl.Segmenter(language, { granularity: "word" }).segment(text);
  const count = [...words].filter((word) => word.isWordLike).length;
  return count < FULL_LINE_WORDS && !QUESTION.test(text);
}

/** What the learner was answering: a short question ("And you?") only makes sense after the line before it. */
function readQuestion({ language, openingLine, turns }: Call): string {
  const [last, before] = turns
    .filter(({ speaker, text }) => speaker === "character" && !isListening(text, language))
    .map(({ text }) => text.trim())
    .toReversed();

  if (!last) {
    return openingLine;
  }

  const isShort = isListening(last.replace(QUESTION, ""), language);
  return isShort ? `${before ?? openingLine} ${last}` : last;
}

/**
 * Speech recognition breaks a sentence over lines, with the character's "Mm" between them, so a
 * line left unfinished goes on in the next.
 */
function listSentences({ language, openingLine, turns }: Call): Sentence[] {
  const { lines, said } = readLearnerLines(turns);
  const segmenter = new Intl.Segmenter(language, { granularity: "sentence" });

  const starts = lines.filter((line, index) => {
    const before = lines[index - 1];

    return (
      !before ||
      ENDING.test(said.slice(before.start, before.end).trimEnd()) ||
      turns.slice(before.number, line.number - 1).some(({ text }) => !isListening(text, language))
    );
  });

  return starts.flatMap(({ number, start }, index) => {
    const before = turns.slice(0, number - 1);
    const question = readQuestion({ language, openingLine, turns: before });

    const turn = before.findLastIndex(
      ({ speaker, text }) => speaker === "character" && !isListening(text, language),
    );

    const end = starts[index + 1]?.start ?? said.length;

    return Array.from(segmenter.segment(said.slice(start, end)), (sentence) => ({
      end: start + sentence.index + sentence.segment.length,
      question,
      start: start + sentence.index,
      turn,
    }));
  });
}

/** Whether a longer correction around these words already says them right. */
function isRewritten({
  fix,
  place,
  quotes,
}: {
  fix: Fix;
  place: Range;
  quotes: readonly Quote[];
}): boolean {
  const rewritten = ` ${normalizeTypedAnswer(fix.better)} `;

  return (
    fix.start <= place.start &&
    fix.end >= place.end &&
    quotes.some(({ better }) => rewritten.includes(` ${normalizeTypedAnswer(better)} `))
  );
}

/** A correction's own "¿" or ending replaces the learner's, so none is written twice. */
function toSpan({ better, place, said }: { better: string; place: Range; said: string }): Range {
  const opening = OPENING_BEFORE.exec(said.slice(0, place.start))?.[0] ?? "";
  const ending = ENDING_NEXT.exec(said.slice(place.end))?.[0] ?? "";

  return {
    end: ENDING.test(better) ? place.end + ending.length : place.end,
    start: OPENING.test(better) ? place.start - opening.length : place.start,
  };
}

/**
 * Where each quote was said. A review quotes only a few words, which can come up more than once;
 * when it isn't certain which it meant, every place they were said is `unsure`.
 */
function placeQuotes({ quotes, turns }: Pick<Call, "turns"> & { quotes: readonly Quote[] }): {
  fixes: Fix[];
  unsure: Range[];
} {
  const { lines, places, said } = readLearnerLines(turns);
  const fixes: Fix[] = [];
  const unsure: Range[] = [];

  const groups = Map.groupBy(
    quotes.toSorted((left, right) => right.quote.length - left.quote.length),
    ({ line, quote }) => `${line ?? ""} ${normalizeTypedAnswer(quote)}`,
  );

  for (const same of groups.values()) {
    const { line = null, quote = "" } = same[0] ?? {};
    const on = lines.find(({ number }) => number === line);

    const open = places(quote).filter(
      (place) =>
        (!on || (place.start >= on.start && place.start < on.end)) &&
        !fixes.some((fix) => isRewritten({ fix, place, quotes: same })),
    );

    const clash = open.some((place) => fixes.some((fix) => overlaps(fix, place)));
    const leavesGap = same.some(({ better }) => GAP.test(better) && !GAP.test(quote));

    if (clash || leavesGap || open.length !== same.length) {
      unsure.push(...open);
    } else {
      fixes.push(
        ...same.map(({ better, why }, index) => {
          const place = open[index] ?? { end: 0, start: 0 };
          return { better, why, ...toSpan({ better, place, said }) };
        }),
      );
    }
  }

  return { fixes, unsure };
}

/** A quote can run across two sentences, which are then one reply. */
function joinSentences({
  fixes,
  sentences,
}: {
  fixes: readonly Fix[];
  sentences: readonly Sentence[];
}): Sentence[] {
  const starts = sentences.filter(
    ({ start }) => !fixes.some((fix) => fix.start < start && fix.end > start),
  );

  return starts.map((sentence, index) => {
    const next = starts[index + 1]?.start ?? Number.POSITIVE_INFINITY;

    return {
      ...sentence,
      end: sentences.findLast(({ start }) => start < next)?.end ?? sentence.end,
    };
  });
}

function firstWord(text: string): string {
  return text.split(/\s/u, 1)[0]?.toLocaleLowerCase() ?? "";
}

/** Cased and punctuated as the learner's words were, so neither tells which reply is right. */
function writeAsSaid(better: string, words: string): string {
  const ending = ENDING.exec(words)?.[0] ?? "";
  const start = firstWord(better) === firstWord(words) ? words.charAt(0) : better.charAt(0);
  return `${start}${better.slice(1)}${ENDING.test(better) ? "" : ending}`;
}

type Said = { language: string; said: string; sentence: Sentence };

function rewrite({ fixes, language, said, sentence }: Said & { fixes: readonly Fix[] }): string {
  const parts = fixes.map((fix, index) => {
    const before = said.slice(fixes[index - 1]?.end ?? sentence.start, fix.start);
    return `${before}${writeAsSaid(fix.better, said.slice(fix.start, fix.end))}`;
  });

  const rest = said.slice(fixes.at(-1)?.end ?? sentence.start, sentence.end);
  const text = [...parts, rest].join("").trim();
  const [first = ""] = said.slice(sentence.start).trimStart();

  return first === first.toLocaleLowerCase(language)
    ? text
    : `${text.charAt(0).toLocaleUpperCase(language)}${text.slice(1)}`;
}

function toMistake({
  before,
  fixes,
  ...saying
}: Said & {
  /** What the learner said just before it in the same reply, without which it may answer nothing. */
  before: string | null;
  fixes: readonly Fix[];
}): SentenceMistake | null {
  const { said, sentence } = saying;
  const whys = [...new Set(fixes.flatMap(({ why }) => why ?? []))];
  const explanation = whys.join(" ");
  const correctAnswer = rewrite({ ...saying, fixes });

  // Each wrong reply keeps one of the learner's mistakes, so what they pick shows which one.
  const wrong = whys
    .slice(0, MAX_WRONG_REPLIES)
    .map((why) => ({
      isCorrect: false,
      reason: why,
      text: rewrite({ ...saying, fixes: fixes.filter((fix) => fix.why !== why) }),
    }));

  // Players show the right reply's reason before the picked one's, which here names the mistake.
  const rightReason = whys.length > 1 ? "" : explanation;
  const replies = [correctAnswer, ...wrong.map(({ text }) => text)];

  return new Set(replies.map((text) => normalizeTypedAnswer(text))).size === replies.length
    ? {
        answer: said.slice(sentence.start, sentence.end).trim(),
        correctAnswer,
        explanation,
        options: [{ isCorrect: true, reason: rightReason, text: correctAnswer }, ...wrong],
        ...(before
          ? { context: sentence.question, question: `${before} ${SHOWN_BLANK}` }
          : { question: sentence.question }),
      }
    : null;
}

/**
 * A practice call's mistakes, one per sentence the learner said, each asked again as the reply to
 * what the character had said. A mistake made again in another sentence isn't repeated, and a
 * sentence with a quote that can't be placed is left out: its right reply could still be wrong.
 */
export function listSentenceMistakes({
  corrections,
  pronunciation,
  ...call
}: Call & {
  corrections: readonly PlacedCorrection[];
  pronunciation: CallFeedback["pronunciation"];
}): SentenceMistake[] {
  const { language, turns } = call;
  const { said } = readLearnerLines(turns);

  const { fixes, unsure } = placeQuotes({
    quotes: [
      ...corrections.flatMap(({ occurrences, why }) =>
        occurrences.map(({ better, line, said: quote }) => ({ better, line, quote, why })),
      ),
      ...pronunciation.map(({ heard, word }) => ({
        better: word,
        line: null,
        quote: heard,
        why: null,
      })),
    ],
    turns,
  });

  const seen = new Set<string>();
  const sentences = joinSentences({ fixes, sentences: listSentences(call) });

  const fixesIn = (sentence: Range) =>
    fixes
      .filter((fix) => overlaps(fix, sentence))
      .toSorted((left, right) => left.start - right.start);

  const isUnsure = (sentence: Range) => unsure.some((place) => overlaps(place, sentence));

  return sentences.flatMap((sentence, index) => {
    const own = fixesIn(sentence);

    const isNew = own.some(({ why }) => why !== null && !seen.has(why));

    if (!isNew || isUnsure(sentence)) {
      return [];
    }

    const last = sentences[index - 1];

    const before =
      last?.turn === sentence.turn && !isUnsure(last)
        ? rewrite({ fixes: fixesIn(last), language, said, sentence: last })
        : null;

    const mistake = toMistake({ before, fixes: own, language, said, sentence });

    if (!mistake) {
      return [];
    }

    own.forEach(({ why }) => why && seen.add(why));
    return [mistake];
  });
}
