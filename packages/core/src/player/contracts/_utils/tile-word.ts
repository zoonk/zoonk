import { isWrittenInLatin } from "@zoonk/utils/languages";
import { segmentWords } from "@zoonk/utils/string";
import { segmentArrangeWords } from "../arrange-words-answers";
import { type SerializedStep, type WordBankOption } from "../prepare-lesson-data";

type Lesson = { language: string; targetLanguage: string | null };

function tileSpelling(word: string): string {
  return word.replaceAll(
    /^[\p{Terminal_Punctuation}\p{Quotation_Mark}\p{Ps}¿¡…]+|[\p{Terminal_Punctuation}\p{Quotation_Mark}\p{Pe}…]+$/gu,
    "",
  );
}

/**
 * Some saved orders copy their tiles ("the room? Where is"), so the sentence's opening word keeps its
 * capital wherever it lands. Only an order that capitalized its own first word shows a real name.
 */
function hasOwnCapitals({ order, words }: { order: string[]; words: string[] }): boolean {
  const [opening = ""] = order;
  return /^\p{Lu}/u.test(opening) && !words.includes(opening);
}

function openingSpelling({
  exercise,
  language,
  words,
}: {
  exercise: SerializedStep;
  language: string;
  words: string[];
}): string {
  const first = tileSpelling(words[0] ?? "");
  const sentence = exercise.sentence;

  if (!sentence || !/^\p{Lu}[^\p{Lu}]*$/u.test(first)) {
    return first;
  }

  const locale = language.split("-")[0];

  if (locale === "en" && /^I(?:$|['’])/u.test(first)) {
    return first;
  }

  const lower = first.toLocaleLowerCase(language);
  const reading = exercise.kind !== "listening";
  const orders = reading ? sentence.otherSentenceOrders : sentence.otherTranslationOrders;

  const orderWords = orders.flatMap((order) =>
    order
      .slice(1)
      .filter((word) => tileSpelling(word) !== first || hasOwnCapitals({ order, words })),
  );

  const spellings = new Set(
    [
      ...words.slice(1),
      ...orderWords,
      ...exercise.vocabularyOptions.flatMap((option) =>
        segmentWords(reading ? option.word : option.translation),
      ),
    ].map((word) => tileSpelling(word)),
  );

  if (spellings.has(lower)) {
    return lower;
  }

  // A translated name may be unrecognizable in another script. Prefer its original spelling
  // unless we saw the lowercase form elsewhere in the lesson.
  const prompt = reading ? sentence.translation : sentence.sentence;

  const possibleName =
    !sentence.readsItself &&
    (isWrittenInLatin(first) !== isWrittenInLatin(prompt) ||
      segmentWords(prompt).some((word) => tileSpelling(word) === first));

  return locale === "de" || possibleName || spellings.has(first) ? first : lower;
}

function labelTile({
  first,
  opening,
  tile,
}: {
  first: string | undefined;
  opening: string;
  tile: WordBankOption;
}): WordBankOption {
  const tileWord = tile.word === first ? opening : tileSpelling(tile.word);
  return tileWord && tileWord !== tile.word ? { ...tile, tileWord } : tile;
}

/** Only the bank loses sentence cues. Stored answers, grading and the original sentence keep their words. */
export function withTileWords({
  exercise,
  lesson,
}: {
  exercise: SerializedStep;
  lesson: Lesson;
}): SerializedStep {
  const { kind, sentence } = exercise;

  if (!sentence || (kind !== "reading" && kind !== "reply" && kind !== "listening")) {
    return exercise;
  }

  const words = segmentArrangeWords({
    kind,
    text: kind === "listening" ? sentence.translation : sentence.sentence,
  });

  const language =
    kind === "listening" ? lesson.language : (lesson.targetLanguage ?? lesson.language);

  const opening = openingSpelling({ exercise, language, words });

  return {
    ...exercise,
    wordBankOptions: exercise.wordBankOptions.map((tile) =>
      labelTile({ first: words[0], opening, tile }),
    ),
  };
}
