import { normalizeString } from "@zoonk/utils/string";
import { type Grade } from "./place-schema";

export type GradeName = {
  key: string;
  names: string[];
  number: number | null;
  order: number;
  short: string;
  words: Set<string>;
};

const RANGE = /\s*(?:–|-|\ba\b|\bà\b|\bao\b|\bal\b|\bbis\b|\bto\b)\s*/u;
const LIST = /\s*(?:[,;/&]|\be\b|\by\b|\band\b|\bet\b|\bund\b)\s*/u;
const ORDINAL = /(?<=\d)\s*(?:[ºª°.]|(?:a|eme|er|nd|o|rd|st|th)\b)/gu;

function readName(name: string): { number: number | null; words: string[] } {
  const plain = normalizeString(name).replaceAll(ORDINAL, " ");
  const number = /\d+/u.exec(plain)?.[0];
  return { number: number ? Number(number) : null, words: plain.match(/\p{L}+/gu) ?? [] };
}

export function listGradeNames(
  stages: readonly { grades: readonly Pick<Grade, "key" | "name" | "short">[] }[],
): GradeName[] {
  return stages
    .flatMap(({ grades }) => grades)
    .map(({ key, name, short }, order) => ({
      key,
      names: [key, short, ...Object.values(name)].map((text) => normalizeString(text)),
      number: readName(short).number,
      order,
      short,
      words: new Set(Object.values(name).flatMap((text) => readName(text).words)),
    }));
}

/** Codes school systems export, by the short name our places use. */
const SHORT_FOR = new Map([
  ["kg", "k"],
  ["kinder", "k"],
]);

/** By its whole name, whatever it has in it: "Pre-K" isn't a range. */
function findNamed({ grades, typed }: { grades: GradeName[]; typed: string }): GradeName | null {
  const said = normalizeString(typed);
  const name = SHORT_FOR.get(said) ?? said;
  return grades.find(({ names }) => names.includes(name)) ?? null;
}

/** "Grades" and "anos" say the same as one of them. */
function isWordOf({ words }: GradeName, word: string): boolean {
  return words.has(word) || words.has(word.replace(/s$/u, ""));
}

/** "5th grade" is grade 5, and "2ª série do EM" is nobody's until the school says whose. */
export function findGrade({
  grades,
  typed,
}: {
  grades: GradeName[];
  typed: string;
}): GradeName | null {
  const { number, words } = readName(typed);

  return (
    findNamed({ grades, typed }) ??
    grades.find(
      (grade) =>
        number !== null && grade.number === number && words.every((word) => isWordOf(grade, word)),
    ) ??
    null
  );
}

/** "6" and "6 - 8" as every grade between the two, or null when one of them isn't a grade here. */
function readRange({ grades, part }: { grades: GradeName[]; part: string }): string[] | null {
  const named = findNamed({ grades, typed: part });

  if (named) {
    return [named.key];
  }

  const [first, ...others] = part.split(RANGE).map((end) => findGrade({ grades, typed: end }));
  const last = others.length > 0 ? others[0] : first;

  if (!first || !last || others.length > 1 || last.order < first.order) {
    return null;
  }

  return grades
    .filter(({ order }) => order >= first.order && order <= last.order)
    .map(({ key }) => key);
}

/** "6", "6º ano", "K-2" and "6, 7 e 8" as the place's grade keys; null when one isn't a grade here. */
export function readGrades({
  grades,
  typed,
}: {
  grades: GradeName[];
  typed: string;
}): string[] | null {
  const named = findNamed({ grades, typed });

  if (named) {
    return [named.key];
  }

  const parts = normalizeString(typed)
    .split(LIST)
    .map((part) => readRange({ grades, part }));

  const keys = parts.flatMap((part) => part ?? []);

  if (!parts.includes(null) && keys.length > 0) {
    return [...new Set(keys)];
  }

  // "6º ano - manhã" is one grade. With another number in it, some of it would be lost.
  const isOne = (typed.match(/\d+/gu) ?? []).length <= 1;
  const only = isOne ? findGrade({ grades, typed }) : null;
  return only && [only.key];
}
