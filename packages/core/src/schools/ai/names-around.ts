import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { hideNames, showSomeNames, toNameWords } from "../messages/hide-names";

/**
 * Every word that names somebody around one student: themselves, the adults at home, their class and whoever
 * teaches it. Not the whole school's, whose names would take half the words out of a text.
 */
export async function listNamesAround(db: SchoolsDb, enrollmentId: string): Promise<string[]> {
  const { classId, personId } = await db.enrollment.findUniqueOrThrow({
    select: { classId: true, personId: true },
    where: { id: enrollmentId },
  });

  const people = await db.schoolPerson.findMany({
    select: { calledName: true, familyName: true, givenName: true },
    where: {
      OR: [
        { id: personId },
        { enrollments: { some: { classId } } },
        { roles: { some: { OR: [{ classId }, { classSubject: { classId } }] } } },
        { children: { some: { childId: personId } } },
      ],
    },
  });

  return toNameWords(people.flatMap((person) => Object.values(person)));
}

/** Nothing anyone types, so texts can be read as one and cut apart again. */
const BETWEEN = "\n\u0000\n";

/**
 * Takes names, phones and addresses out of what a model is about to read, with the same mark for the same name
 * in every text. `putBack` gives its answer with the names where the marks are, so a passage it copied is the
 * student's own words again. Null when it made a mark up.
 */
export function takeNamesOut(
  texts: readonly string[],
  words: readonly string[],
): { putBack: <Answer>(answer: Answer) => Answer | null; texts: string[] } {
  const whole = texts.map((text) => text.replaceAll("\u0000", "")).join(BETWEEN);
  const { names, text: hidden } = hideNames(whole, words);

  return {
    putBack: <Answer>(answer: Answer) => {
      let isMadeUp = false;

      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same answer, with other letters in its strings.
      const read = JSON.parse(JSON.stringify(answer), (_, value: unknown) => {
        const shown = typeof value === "string" ? showSomeNames(value, names) : value;
        isMadeUp ||= typeof value === "string" && shown === null;
        return shown;
      }) as Answer;

      return isMadeUp ? null : read;
    },
    texts: hidden.split(BETWEEN),
  };
}
