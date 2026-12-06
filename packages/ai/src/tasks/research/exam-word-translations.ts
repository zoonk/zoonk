import { replaceEmDashes } from "@zoonk/utils/string";

export type ExamWordLine = { kind: string; text: string };

export type ExamWordOutput = { translations: { id: number; text: string }[] };

/** Sentences that state a number a candidate acts on, such as the score to pass. */
const NUMBER_KINDS = new Set(["award", "format", "gradingRule", "rule", "scoringNote"]);

/** Names the app tells an exam's parts apart by, so two of one kind can't read the same. */
const KEY_KINDS = new Set(["choiceGroup", "group", "part", "section", "subject"]);

const NUMBER_PATTERN = /\d+/gu;

function listNumbers(text: string): string[] {
  return text.match(NUMBER_PATTERN) ?? [];
}

function keepsNumbers({ line, translation }: { line: string; translation: string }): boolean {
  const left = listNumbers(translation);

  return listNumbers(line).every((number) => {
    const index = left.indexOf(number);

    if (index === -1) {
      return false;
    }

    left.splice(index, 1);
    return true;
  });
}

function cleanTranslation(text: string): string {
  return replaceEmDashes(text.trim()).replaceAll(/\s+/gu, " ");
}

function findLineProblem({
  line,
  number,
  written,
}: {
  line: ExamWordLine;
  number: number;
  written: readonly string[];
}): string | null {
  const [translation, ...repeats] = written;

  if (translation === undefined) {
    return `Line ${number} has no translation`;
  }

  if (repeats.length > 0) {
    return `Line ${number} is translated more than once`;
  }

  if (!translation) {
    return `Line ${number} has an empty translation`;
  }

  return NUMBER_KINDS.has(line.kind) && !keepsNumbers({ line: line.text, translation })
    ? `Line ${number} loses a number`
    : null;
}

type ReadLine = { line: ExamWordLine; number: number; translation: string | undefined };

function findSharedNames(read: readonly ReadLine[]): string[] {
  const named = read.filter(({ line, translation }) => KEY_KINDS.has(line.kind) && translation);

  const groups = Map.groupBy(
    named,
    ({ line, translation }) => `${line.kind}:${translation?.toLowerCase()}`,
  );

  return [...groups.values()].flatMap(([first, second]) =>
    first && second ? [`Lines ${first.number} and ${second.number} read the same`] : [],
  );
}

/**
 * What the answer gives each line, with what code can repair repaired, and what makes it unusable:
 * a line with no wording, with two, a rule whose numbers changed, or two names made one. A problem
 * names lines by number, never by text: a notice read from a learner's own files is private.
 */
export function readExamWordTranslations({
  lines,
  output,
}: {
  lines: readonly ExamWordLine[];
  output: ExamWordOutput;
}): { problems: string[]; words: Record<string, string> } {
  const byId = Map.groupBy(output.translations, (entry) => entry.id);
  const unknown = [...byId.keys()].filter((id) => id < 1 || id > lines.length);

  const read = lines.map((line, index) => {
    const number = index + 1;
    const written = (byId.get(number) ?? []).map((entry) => cleanTranslation(entry.text));

    return {
      line,
      number,
      problem: findLineProblem({ line, number, written }),
      translation: written[0],
    };
  });

  return {
    problems: [
      ...read.flatMap(({ problem }) => problem ?? []),
      ...unknown.map((id) => `Translation ${id} matches no line`),
      ...findSharedNames(read),
    ],
    words: Object.fromEntries(
      read.flatMap(({ line, translation }) => (translation ? [[line.text, translation]] : [])),
    ),
  };
}
