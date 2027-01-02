import { normalizeString } from "@zoonk/utils/string";
import { type GradeName, findGrade, readGrades } from "../places/read-grades";
import { type PairMeaning, readMixed } from "./read-pair";

export type ListClassName = {
  gradeKeys: string[];
  /** The same for "6A", "6º A" and "6º ano A". */
  key: string;
  name: string;
  shift: string | null;
};

const SHIFTS = new Map(
  Object.entries({
    afternoon:
      "afternoon, pm, tarde, vespertino, vespertina, vesp, nachmittag, apres midi, pomeriggio, ogle, popoludnie, 午後, 오후",
    evening:
      "evening, night, noite, noturno, noturna, not, noche, nocturno, abend, soir, sera, aksam, wieczor, 夜間, 야간",
    fullDay: "full day, integral, jornada completa, tiempo completo, ganztag, tam gun",
    morning:
      "morning, am, manha, matutino, matutina, mat, manana, vormittag, matin, mattina, sabah, rano, 午前, 오전",
  }).flatMap(([shift, words]) => words.split(", ").map((word) => [word, shift] as const)),
);

const CLASS_WORDS =
  /^(?:turma|class|classe|klasse|clase|grupo|group|form|reg|section|seccion|secao|paralelo|sala|room|klasa|sinif|sube)\b[\s:.-]*/iu;

/** What a school calls a shift, as one of four that every place has. */
export function readShift(text: string): string | null {
  return (
    SHIFTS.get(
      normalizeString(text)
        .replaceAll(/[^\p{L} ]/gu, "")
        .trim(),
    ) ?? null
  );
}

function takeShift(text: string): { rest: string; shift: string | null } {
  const parts = text.split(/\s+[-–|/]\s+|\s*[()]\s*|\s+/u).filter(Boolean);
  const shifted = parts.find((part) => readShift(part));

  return shifted
    ? {
        rest: text
          .replace(shifted, "")
          .replaceAll(/\(\s*\)|\s+[-–|/]\s*$/gu, "")
          .replaceAll(/\s+/gu, " ")
          .trim(),
        shift: readShift(shifted),
      }
    : { rest: text, shift: null };
}

/** "Class 6A - morning" is 6A. */
export function takeName(text: string): { rest: string; shift: string | null } {
  return takeShift(text.replace(CLASS_WORDS, ""));
}

const SECTION =
  /^(?<grade>.*?(?:\d\s*[º°ª.]?|\p{L}{2,}\.?))\s*[-–/\s]?\s*["“']?(?<section>(?![ºª])\p{L}|(?<!\d)\d)["”']?$/u;

/** "6º ano A", "6A" and "Year 3 Oak" as the grade each names and what's left of its name. */
function splitClassName({ grades, text }: { grades: GradeName[]; text: string }): {
  gradeKey: string | null;
  section: string;
} {
  const split = SECTION.exec(text)?.groups;
  const whole = findGrade({ grades, typed: text });
  const byLetter = findGrade({ grades, typed: split?.grade ?? "" });
  // "6a" is also how some people write "6ª", which `findGrade` reads as the grade alone.
  const isWhole = whole && !(byLetter && /\d/u.test(split?.grade ?? ""));

  if (isWhole) {
    return { gradeKey: whole.key, section: "" };
  }

  if (byLetter) {
    return { gradeKey: byLetter.key, section: split?.section ?? "" };
  }

  const words = text.split(" ");

  const start = words
    .map((_, index) => words.length - index - 1)
    .find((count) => count > 0 && findGrade({ grades, typed: words.slice(0, count).join(" ") }));

  return start
    ? {
        gradeKey: findGrade({ grades, typed: words.slice(0, start).join(" ") })?.key ?? null,
        section: words.slice(start).join(" "),
      }
    : { gradeKey: null, section: "" };
}

const LONGEST_NAME = 80;
const SHOUTED = /\p{Lu}{3,}/gu;
const ROMAN = /^[IVX]+$/u;

/** "6º ANO A" reads "6º Ano A", and "MATERNAL III" keeps its number. */
function quiet(name: string): string {
  return name.replaceAll(SHOUTED, (word) =>
    ROMAN.test(word) ? word : word.slice(0, 1) + word.slice(1).toLowerCase(),
  );
}

function toKey(gradeKeys: string[], section: string): string {
  return [gradeKeys.join("+"), normalizeString(section)].filter(Boolean).join(" ");
}

/**
 * The grades come from the list's own column when it has one, else from the class's name. Empty when
 * neither says a grade this place has: "Oak class" needs a person.
 */
export function readClassName({
  gradeText,
  grades,
  pair = "section",
  text,
}: {
  gradeText: string;
  grades: GradeName[];
  /** What its two numbers are, when it's only that. */
  pair?: PairMeaning;
  text: string;
}): ListClassName | null {
  if (text.length > LONGEST_NAME) {
    return null;
  }

  const { rest, shift } = takeName(text);
  const letter = /^["“']?(?<letter>\p{L}|\d{1,2})["”']?$/u.exec(rest)?.groups?.letter;
  const byColumn = gradeText ? (readGrades({ grades, typed: gradeText }) ?? []) : [];

  if (!rest && byColumn.length === 0) {
    return null;
  }

  const mixed = readMixed({ grades, pair, text: rest });

  if (mixed) {
    const { gradeKeys, section } = mixed;
    return { gradeKeys, key: toKey(gradeKeys, section), name: quiet(rest), shift };
  }

  const { gradeKey, section } = splitClassName({ grades, text: rest });
  const gradeKeys = byColumn.length > 0 ? byColumn : [gradeKey].filter((key) => key !== null);
  const shorts = grades.filter(({ key }) => gradeKeys.includes(key)).map(({ short }) => short);
  const isLetterAlone = (letter !== undefined && byColumn.length > 0) || !rest;
  const isGraded = isLetterAlone || gradeKey !== null;

  return {
    gradeKeys,
    key: isGraded
      ? toKey(gradeKeys, isLetterAlone ? (letter ?? "") : section)
      : normalizeString(rest),
    name: isLetterAlone ? `${shorts.join("/")}${letter ?? ""}` : quiet(rest),
    shift,
  };
}
