import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { findOnWordEdges } from "@zoonk/ai/tasks/language/_utils/learner-quotes";
import { type CallFeedback, type ConversationTurn } from "../conversation-contract";

/** More choices than this read as a list to compare, not a reply to pick. */
const MAX_WRONG_REPLIES = 3;

const MIN_QUESTION_WORDS = 3;
const END_PUNCTUATION = /[.?!…。？！]+$/u;
const PUNCTUATION_NEXT = /^[.?!…。？！]+/u;

type Range = { end: number; start: number };

/** `why` is null for a word speech recognition misheard: it's put right, but it was no mistake. */
type Fix = Range & { better: string; why: string | null };

type Sentence = Range & { question: string };

export type SentenceMistake = {
  answer: string;
  correctAnswer: string;
  explanation: string;
  options: { isCorrect: boolean; reason: string; text: string }[];
  question: string;
};

function overlaps(left: Range, right: Range): boolean {
  return left.start < right.end && right.start < left.end;
}

function countWords(text: string, language: string): number {
  const words = new Intl.Segmenter(language, { granularity: "word" }).segment(text);
  return [...words].filter((word) => word.isWordLike).length;
}

/** What each line answers: the character's last full line, past an "Mm" or an "Ah, sì?". */
function listSentences({
  language,
  openingLine,
  turns,
}: {
  language: string;
  openingLine: string;
  turns: readonly ConversationTurn[];
}): { said: string; sentences: Sentence[] } {
  const segmenter = new Intl.Segmenter(language, { granularity: "sentence" });

  const lines = turns.flatMap((turn, index) => {
    const asked = turns
      .slice(0, index)
      .findLast(
        ({ speaker, text }) =>
          speaker === "character" && countWords(text, language) >= MIN_QUESTION_WORDS,
      );

    return turn.speaker === "learner"
      ? [{ question: asked?.text.trim() ?? openingLine, text: turn.text.normalize("NFC") }]
      : [];
  });

  const starts = lines.map((_, index) =>
    lines.slice(0, index).reduce((length, line) => length + line.text.length + 1, 0),
  );

  return {
    said: lines.map((line) => line.text).join(" "),
    sentences: lines.flatMap(({ question, text }, index) =>
      Array.from(segmenter.segment(text), ({ index: offset, segment }) => {
        const start = (starts[index] ?? 0) + offset;
        return { end: start + segment.length, question, start };
      }),
    ),
  };
}

function findPlaces(said: string, quote: string, from = 0): Range[] {
  const start = findOnWordEdges(said, quote, from);
  const place = { end: start + quote.length, start };
  return start === -1 ? [] : [place, ...findPlaces(said, quote, place.end)];
}

type Quote = { better: string; quote: string; why: string | null };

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
  return (
    fix.start <= place.start &&
    fix.end >= place.end &&
    quotes.some(({ better }) => findOnWordEdges(fix.better, better) !== -1)
  );
}

/** A correction with its own ending replaces the learner's too, so none is written twice. */
function endWith({ fix, place, said }: { fix: Quote; place: Range; said: string }): number {
  const next = PUNCTUATION_NEXT.exec(said.slice(place.end))?.[0] ?? "";
  return END_PUNCTUATION.test(fix.better) ? place.end + next.length : place.end;
}

/**
 * Where each quote was said. A review quotes only a few words, which can come up more than once in
 * a call; when it isn't certain which it meant, every place they were said is `unsure`.
 */
function placeQuotes({ quotes, said }: { quotes: readonly Quote[]; said: string }) {
  const groups = [...Map.groupBy(quotes, ({ quote }) => quote)].toSorted(
    ([left], [right]) => right.length - left.length,
  );

  return groups.reduce<{ fixes: Fix[]; unsure: Range[] }>(
    ({ fixes, unsure }, [quote, same]) => {
      const open = findPlaces(said, quote).filter(
        (place) => !fixes.some((fix) => isRewritten({ fix, place, quotes: same })),
      );

      const clash = open.some((place) => fixes.some((fix) => overlaps(fix, place)));

      if (open.length > 0 && (clash || open.length !== same.length)) {
        return { fixes, unsure: [...unsure, ...open] };
      }

      const placed = open.flatMap((place, index) => {
        const fix = same[index];

        return fix
          ? [
              {
                better: fix.better,
                end: endWith({ fix, place, said }),
                start: place.start,
                why: fix.why,
              },
            ]
          : [];
      });

      return { fixes: [...fixes, ...placed], unsure };
    },
    { fixes: [], unsure: [] },
  );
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
  const ending = END_PUNCTUATION.exec(words)?.[0] ?? "";
  const start = firstWord(better) === firstWord(words) ? words.charAt(0) : better.charAt(0);
  return `${start}${better.slice(1)}${END_PUNCTUATION.test(better) ? "" : ending}`;
}

function rewrite({
  fixes,
  language,
  said,
  sentence,
}: {
  fixes: readonly Fix[];
  language: string;
  said: string;
  sentence: Range;
}): string {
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
  fixes,
  language,
  said,
  sentence,
}: {
  fixes: readonly Fix[];
  language: string;
  said: string;
  sentence: Sentence;
}): SentenceMistake | null {
  const whys = [...new Set(fixes.flatMap(({ why }) => why ?? []))];
  const explanation = whys.join(" ");
  const write = (applied: readonly Fix[]) => rewrite({ fixes: applied, language, said, sentence });
  const correctAnswer = write(fixes);

  // Each wrong reply keeps one of the learner's mistakes, so what they pick shows which one.
  const wrong = whys
    .slice(0, MAX_WRONG_REPLIES)
    .map((why) => ({
      isCorrect: false,
      reason: why,
      text: write(fixes.filter((fix) => fix.why !== why)),
    }));

  const texts = new Set(
    [correctAnswer, ...wrong.map(({ text }) => text)].map((text) => normalizeTypedAnswer(text)),
  );

  return wrong.length > 0 && texts.size === wrong.length + 1
    ? {
        answer: said.slice(sentence.start, sentence.end).trim(),
        correctAnswer,
        explanation,
        options: [{ isCorrect: true, reason: explanation, text: correctAnswer }, ...wrong],
        question: sentence.question,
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
  language,
  openingLine,
  pronunciation,
  turns,
}: Pick<CallFeedback, "corrections" | "pronunciation"> & {
  /** The language the call was in. */
  language: string;
  openingLine: string;
  turns: readonly ConversationTurn[];
}): SentenceMistake[] {
  const { said, sentences } = listSentences({ language, openingLine, turns });

  const { fixes, unsure } = placeQuotes({
    quotes: [
      ...corrections.flatMap(({ occurrences, why }) =>
        occurrences.map(({ better, said: quote }) => ({ better, quote, why })),
      ),
      ...pronunciation.map(({ heard, word }) => ({ better: word, quote: heard, why: null })),
    ],
    said,
  });

  const seen = new Set<string>();

  return joinSentences({ fixes, sentences }).flatMap((sentence) => {
    const own = fixes
      .filter((fix) => overlaps(fix, sentence))
      .toSorted((left, right) => left.start - right.start);

    const isNew = own.some(({ why }) => why !== null && !seen.has(why));

    if (!isNew || unsure.some((place) => overlaps(place, sentence))) {
      return [];
    }

    const mistake = toMistake({ fixes: own, language, said, sentence });

    if (!mistake) {
      return [];
    }

    own.forEach(({ why }) => why && seen.add(why));
    return [mistake];
  });
}
