import "server-only";
import { foundRow } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { NAME_PARTS } from "../day/shown-name";
import { type WordsOf } from "../messages/find-phones";
import { hideNames, listNamesIn, showSomeNames, toNameWords } from "../messages/hide-names";

export type NamesAround = {
  /** The child, the adults at home and their other children, and the class. Found however they're typed. */
  near: string[];
  /** The school's staff, by last name: only where it's written as a name, since it's often a word too. */
  staff: string[];
  /** Their first names, only after a title: "tia Ana". */
  staffFirst: string[];
};

type Named = { calledName: string | null; familyName: string | null; givenName: string };

/**
 * Someone's whole name, and each first name beside a last one: "Carl Yoon" is a person where "Carl" alone, like
 * "Will" or "Grace", may be a word. In scripts that write no spaces, one follows the other.
 */
function toWholeNames({ calledName, familyName, givenName }: Named): string[] {
  const family = familyName ?? "";
  const lasts = toNameWords([family]);
  const firsts = toNameWords([givenName, calledName]);

  return [
    ...(family ? [`${givenName} ${family}`] : []),
    ...firsts.flatMap((first) =>
      lasts.flatMap((last) => [`${first} ${last}`, `${last} ${first}`, `${last}${first}`]),
    ),
  ];
}

/**
 * Who's around one student, by the words they're called: not every family of the school, whose names would take
 * half the words out of a text.
 */
export async function listNamesAround(db: SchoolsDb, enrollmentId: string): Promise<NamesAround> {
  const { classId, personId } = foundRow(
    await db.query.enrollments.findFirst({
      columns: { classId: true, personId: true },
      where: { id: enrollmentId },
    }),
  );

  const near = await db.query.schoolPeople.findMany({
    ...NAME_PARTS,
    where: {
      OR: [
        { id: personId },
        { mergedIntoId: personId },
        { enrollments: { classId } },
        { children: { childId: personId } },
        { adults: { adult: { children: { childId: personId } } } },
      ],
    },
  });

  const staff = await db.query.schoolPeople.findMany({ ...NAME_PARTS, where: { roles: true } });

  return {
    near: [
      ...toNameWords(near.flatMap((person) => Object.values(person))),
      ...staff.flatMap((person) => toWholeNames(person)),
    ],
    staff: toNameWords(staff.map(({ familyName }) => familyName)),
    staffFirst: toNameWords(staff.flatMap(({ calledName, givenName }) => [calledName, givenName])),
  };
}

/** The same without the names a question is about, such as an Ava who shares her apples. */
export function leaveOut(names: NamesAround, asked: string): NamesAround {
  const ofQuestion = listNamesIn(asked, Object.values(names).flat());
  const listLeft = (some: readonly string[]) => some.filter((name) => !ofQuestion.has(name));

  return {
    near: listLeft(names.near),
    staff: listLeft(names.staff),
    staffFirst: listLeft(names.staffFirst),
  };
}

/** Nothing anyone types, so texts can be read as one and cut apart again. */
const BETWEEN = "\n\u0000\n";

/**
 * Takes names, phones and addresses out of what a model is about to read, with the same mark for the same name
 * in every text. `putBack` gives its answer with the names where the marks are, so a passage it copied is the
 * student's own words again. Null when it made a mark up.
 */
export function takeNamesOut({
  names: { near, staff, staffFirst },
  of,
  texts,
}: {
  names: NamesAround;
  /** A phone is one by another rule in a lesson's answer, where a number is usually the answer. */
  of: Exclude<WordsOf, "message">;
  texts: readonly string[];
}): { putBack: <Answer>(answer: Answer) => Answer | null; texts: string[] } {
  const whole = texts.map((text) => text.replaceAll("\u0000", "")).join(BETWEEN);

  const { names, text: hidden } = hideNames(whole, near, {
    afterTitles: staffFirst,
    alsoWords: staff,
    of,
  });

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
