import { createWordFinder, toLineKey } from "../../language/words/find-words";

const CHOICES = 4;
const OPENER = 3;
const REVIEW = 10;
export const MAX_MEANING = 500;

type Line = { lessonId: string; sentence: { sentence: string }; translation: string };
type Due = { id: string; text: string; wordId: string };
type Taught = { lessonId: string; translation: string; wordId: string };

function options(correct: string, others: string[]) {
  return [...new Set([correct, ...others])].slice(0, CHOICES).toSorted();
}

export function reviewCards({
  due,
  finished,
  language,
  opener,
  sentences,
  taught,
}: {
  due: Due[];
  finished: ReadonlySet<string>;
  language: string;
  opener: boolean;
  sentences: Line[];
  taught: Taught[];
}) {
  const glossary = new Map(
    taught.filter((row) => finished.has(row.lessonId)).map((row) => [row.wordId, row.translation]),
  );

  const words = due.filter((word) => glossary.has(word.wordId)).slice(0, opener ? OPENER : REVIEW);
  const find = createWordFinder({ language, words });
  const used = new Set<string>();

  const lines = sentences
    .filter((row) => finished.has(row.lessonId) && row.sentence.sentence.length <= MAX_MEANING)
    .map(({ sentence: { sentence }, translation }) => ({
      key: toLineKey({ language, text: sentence }),
      sentence,
      translation,
      words: find(sentence),
    }));

  return words.flatMap(({ id, text, wordId }) => {
    const line = lines.find(
      (row) => !used.has(row.key) && row.words.some((word) => word.id === id),
    );

    if (line) {
      const others = lines.filter(
        (row) => row.key !== line.key && row.translation !== line.translation,
      );

      const choices = options(
        line.sentence,
        others.map((row) => row.sentence),
      );

      if (choices.length > 1) {
        used.add(line.key);
        return [{ choices, id, meaning: line.sentence, text: line.translation }];
      }
    }

    const meaning = glossary.get(wordId);

    if (!meaning || meaning.length > MAX_MEANING) {
      return [];
    }

    const choices = options(meaning, [...glossary.values()]);
    return choices.length > 1 ? [{ choices, id, meaning, text }] : [];
  });
}
