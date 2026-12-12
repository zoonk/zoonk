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
  const reading = exercise.kind === "reading";
  const orders = reading ? sentence.otherSentenceOrders : sentence.otherTranslationOrders;

  const spellings = new Set(
    [
      ...words.slice(1),
      ...orders.flatMap((order) => order.slice(1)),
      ...exercise.vocabularyOptions.map((option) => (reading ? option.word : option.translation)),
    ].map((word) => tileSpelling(word)),
  );

  if (spellings.has(lower)) {
    return lower;
  }

  // Keep German nouns and names shared by the two sentences when there's no lowercase example.
  const prompt = reading ? sentence.translation : sentence.sentence;

  const shared =
    !sentence.readsItself && segmentWords(prompt).some((word) => tileSpelling(word) === first);

  return locale === "de" || shared || spellings.has(first) ? first : lower;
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

  if (!sentence || (kind !== "reading" && kind !== "listening")) {
    return exercise;
  }

  const words = segmentArrangeWords({
    kind,
    text: kind === "reading" ? sentence.sentence : sentence.translation,
  });

  const language =
    kind === "reading" ? (lesson.targetLanguage ?? lesson.language) : lesson.language;

  const opening = openingSpelling({ exercise, language, words });

  return {
    ...exercise,
    wordBankOptions: exercise.wordBankOptions.map((tile) =>
      labelTile({ first: words[0], opening, tile }),
    ),
  };
}
