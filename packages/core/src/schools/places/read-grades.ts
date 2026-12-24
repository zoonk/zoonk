import { normalizeString } from "@zoonk/utils/string";
import { type Stage } from "./place-schema";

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

export function listGradeNames(stages: Stage[]): GradeName[] {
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

/** "5th grade" is grade 5, and "2ª série do EM" is nobody's until the school says whose. */
export function findGrade({
  grades,
  typed,
}: {
  grades: GradeName[];
  typed: string;
}): GradeName | null {
  const said = normalizeString(typed);
  const name = SHORT_FOR.get(said) ?? said;
  const { number, words } = readName(typed);

  return (
    grades.find(({ names }) => names.includes(name)) ??
    grades.find(
      (grade) =>
        number !== null && grade.number === number && words.every((word) => grade.words.has(word)),
    ) ??
    null
  );
}

/** "6", "6º ano", "K-2" and "6, 7 e 8" as the place's grade keys; null when one isn't a grade here. */
export function readGrades({
  grades,
  typed,
}: {
  grades: GradeName[];
  typed: string;
}): string[] | null {
  const whole = findGrade({ grades, typed });

  if (whole) {
    return [whole.key];
  }

  const parts = typed
    .toLowerCase()
    .split(LIST)
    .map((part) => {
      const [first, last] = part.split(RANGE).map((end) => findGrade({ grades, typed: end }));

      return first && last !== null
        ? grades.filter(({ order }) => order >= first.order && order <= (last ?? first).order)
        : [];
    });

  return parts.some((part) => part.length === 0) ? null : parts.flat().map(({ key }) => key);
}
