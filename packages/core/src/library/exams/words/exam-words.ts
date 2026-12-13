import { getBaseLanguage } from "@zoonk/utils/languages";
import { type ExamText, type ExamWord, mapExamText } from "./exam-text";

/** An exam's text in one language, by its official wording. */
export type ExamWords = Readonly<Record<string, string>>;

/** `officialName` is only for matching the exam, such as finding its scale; never for display. */
export type LearnerExam = ExamText & { officialName: string };

/** Its message carries no exam text: a notice read from a learner's own files is private. */
export class MissingExamWordsError extends Error {
  constructor({ language, missing }: { language: string; missing: readonly ExamWord[] }) {
    super(`An exam has ${missing.length} text(s) with no ${language} wording yet.`);
    this.name = "MissingExamWordsError";
  }
}

type Languages = { blueprintLanguage: string; language: string };

/** An exam whose documents are in the learner's own language is read as it is. */
export function needsExamWords({ blueprintLanguage, language }: Languages): boolean {
  return getBaseLanguage(blueprintLanguage) !== getBaseLanguage(language);
}

export function toExamWords(stored: unknown): ExamWords {
  if (typeof stored !== "object" || stored === null || Array.isArray(stored)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(stored).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" && entry[1].trim().length > 0,
    ),
  );
}

/**
 * Every distinct text of the exam a learner can read, with the first kind it's used as and what a
 * written section by that name asks, wherever the walk meets it.
 */
export function listExamWords(exam: ExamText): ExamWord[] {
  const found = new Map<string, ExamWord>();

  mapExamText(exam, (word) => {
    const first = found.get(word.text);

    if (!first) {
      found.set(word.text, word);
    } else if (word.asks && !first.asks) {
      found.set(word.text, { ...first, asks: word.asks });
    }

    return word.text;
  });

  return [...found.values()];
}

/**
 * In the documents' own language each text is its own wording, except the one the documents never
 * give: the name of a written part that shares its paper's.
 */
export function fillOfficialWords({
  list,
  stored,
  ...languages
}: Languages & { list: readonly ExamWord[]; stored: ExamWords }): ExamWords {
  return needsExamWords(languages)
    ? stored
    : {
        ...Object.fromEntries(
          list.flatMap(({ kind, text }) => (kind === "writtenPart" ? [] : [[text, text]])),
        ),
        ...stored,
      };
}

export function missingExamWords({
  list,
  words,
}: {
  list: readonly ExamWord[];
  words: ExamWords;
}): ExamWord[] {
  return list.filter(({ text }) => !Object.hasOwn(words, text));
}

/**
 * A name with no wording yet stays as the documents word it, so the exam still reads whole; a
 * sentence with none (a rule, a section's tools, the scoring note, a date's label) is left out. A
 * written part with no name of its own yet isn't missing one: it reads by its paper's.
 */
export function localizeExamText({ exam, words }: { exam: ExamText; words: ExamWords }): {
  exam: ExamText;
  missing: ExamWord[];
} {
  const missing = new Map<string, ExamWord>();

  const localized = mapExamText(exam, (word) => {
    if (Object.hasOwn(words, word.text)) {
      return words[word.text] ?? null;
    }

    if (word.kind !== "writtenPart") {
      missing.set(word.text, word);
    }

    return null;
  });

  return { exam: localized, missing: [...missing.values()] };
}

/** `words` is null for an exam whose documents are in the learner's language. */
export function localizeExam(exam: ExamText, words: ExamWords | null): LearnerExam {
  const localized = words ? localizeExamText({ exam, words }).exam : exam;
  return { ...localized, officialName: exam.name };
}
