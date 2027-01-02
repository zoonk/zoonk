export type TypedStudent = { name: string; number: number | null };

const MOST_STUDENTS = 100;
const APART = /[\n,;\t]+/u;
const NUMBERED = /^(?<number>\d{1,3})[.):\s-]+(?<name>\D.*)$/u;
const ONLY_NUMBER = /^\d{1,3}$/u;

/**
 * What a class list keeps when nobody answers for its records yet: a first name, with the last one's first
 * letter to tell two apart.
 */
function shorten(name: string): string {
  const [first = "", ...rest] = name.split(/\s+/u);
  const last = rest.at(-1);
  const [letter] = last ?? "";
  return letter ? `${first} ${letter.toLocaleUpperCase()}.` : first;
}

function readStudent(line: string): TypedStudent {
  if (ONLY_NUMBER.test(line)) {
    return { name: line, number: Number(line) };
  }

  const numbered = NUMBERED.exec(line)?.groups;

  return numbered?.name
    ? { name: shorten(numbered.name), number: Number(numbered.number) }
    : { name: shorten(line), number: null };
}

/** A number said twice is the first one's, and whoever has none gets the next free one in turn. */
function numberStudents(students: readonly TypedStudent[]): (TypedStudent & { number: number })[] {
  const keepsOwn = students.map(
    ({ number }, index) =>
      number !== null && students.findIndex((one) => one.number === number) === index,
  );

  const taken = new Set(students.map(({ number }) => number));

  const free = Array.from({ length: MOST_STUDENTS * 2 }, (_, index) => index + 1).filter(
    (number) => !taken.has(number),
  );

  return students.map((student, index) => {
    const place = keepsOwn.slice(0, index).filter((own) => !own).length;
    const number = keepsOwn[index] ? student.number : free[place];
    return { ...student, number: number ?? index + 1 };
  });
}

/**
 * Names or numbers from one box: one on each line or between commas, "1 Ava" with its number, or a lone "26"
 * for a class of 26 known by their numbers. Whoever has no number gets the next free one, in this order.
 */
export function readStudentNames(typed: string): (TypedStudent & { number: number })[] {
  const lines = typed
    .split(APART)
    .map((line) => line.trim())
    .filter(Boolean);

  const [only] = lines;

  if (lines.length === 1 && only && ONLY_NUMBER.test(only)) {
    return Array.from({ length: Math.min(Number(only), MOST_STUDENTS) }, (_, index) => ({
      name: String(index + 1),
      number: index + 1,
    }));
  }

  const students = lines.slice(0, MOST_STUDENTS).map((line) => readStudent(line));

  return numberStudents(students);
}
