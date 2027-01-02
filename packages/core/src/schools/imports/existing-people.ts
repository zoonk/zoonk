import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { listClassLanguages } from "../language/class-language";
import { inClassFrom } from "../people/enroll";
import { type GradeName } from "../places/read-grades";
import { liveRole } from "../roles/role-rules";
import { type Comparable } from "./compare-people";
import { readClassName } from "./read-class-name";

export type OfficialNumber = { label: string; value: string };

/** A class's name as a list would say it, so "6A" here and "6º A" there are one. */
function toClassKey(
  grades: GradeName[],
  { gradeKeys, name }: { gradeKeys: string[]; name: string },
): string {
  const pair = gradeKeys.length > 1 ? "grades" : "section";
  return readClassName({ gradeText: "", grades, pair, text: name })?.key ?? name;
}

export type ToClassKey = (schoolClass: { gradeKeys: string[]; name: string }) => string;

/** How this list finds a class the school has. Duolingo's reports name each one whole. */
export function makeClassKey({
  duolingo,
  grades,
}: {
  duolingo: unknown;
  grades: GradeName[];
}): ToClassKey {
  return duolingo ? ({ name }) => name : (schoolClass) => toClassKey(grades, schoolClass);
}

export function openNumbers(sealed: string | null): OfficialNumber[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `toNumberFields` is the one that writes it.
  return sealed ? (JSON.parse(unseal(sealed)) as OfficialNumber[]) : [];
}

const PERSON = {
  columns: { birthDate: true, familyName: true, givenName: true, id: true, officialNumbers: true },
  with: { contacts: { columns: { address: true } } },
} as const;

function toComparable({
  birthDate,
  officialNumbers,
  ...person
}: {
  birthDate: Date | null;
  contacts: { address: string }[];
  familyName: string | null;
  givenName: string;
  id: string;
  officialNumbers: string | null;
}): Omit<Comparable, "classKeys"> {
  return {
    ...person,
    birthDate: birthDate ? toIsoDay(birthDate) : null,
    numbers: openNumbers(officialNumbers),
  };
}

/** Everyone the school has, as a list's people are compared. A person joined to another isn't there twice. */
export async function readExistingPeople({
  db,
  toKey,
  today,
}: {
  db: SchoolsDb;
  toKey: ToClassKey;
  today: Date;
}) {
  const students = await db.query.schoolPeople.findMany({
    columns: PERSON.columns,
    orderBy: { createdAt: "asc" },
    where: { enrollments: true, mergedIntoId: { isNull: true } },
    with: {
      ...PERSON.with,
      adults: { columns: { id: true }, limit: 1 },
      enrollments: {
        columns: { gradeKey: true },
        // A list made before a move says one class, and one made after it the other.
        where: { ...inClassFrom(today), schoolClass: { year: { state: "open" } } },
        with: { schoolClass: { columns: { gradeKeys: true, name: true } } },
      },
      studentEmails: { columns: { address: true } },
    },
  });

  const staff = await db.query.schoolPeople.findMany({
    ...PERSON,
    orderBy: { createdAt: "asc" },
    where: { mergedIntoId: { isNull: true }, roles: liveRole(new Date()) },
  });

  const years = await db.query.schoolYears.findMany({
    columns: { state: true },
    where: { state: { ne: "closed" } },
    with: {
      classes: {
        columns: { gradeKeys: true, name: true },
        with: { subjects: { columns: { grades: true } } },
      },
    },
  });

  // A list goes into the year that's open, so its classes are read last and win over a draft's.
  const inOrder = years.toSorted((a, b) => Number(a.state === "open") - Number(b.state === "open"));

  return {
    classes: inOrder
      .flatMap(({ classes }) => classes)
      .map((one) => ({
        gradeKeys: one.gradeKeys,
        key: toKey(one),
        languages: listClassLanguages(one.subjects),
      })),
    staff: staff.map((person) => ({ ...toComparable(person), classKeys: [] })),
    students: students.map(({ adults, contacts, enrollments, studentEmails, ...person }) => ({
      ...toComparable({ ...person, contacts: [...contacts, ...studentEmails] }),
      classKeys: enrollments.map(({ schoolClass }) => toKey(schoolClass)),
      grades: Object.fromEntries(
        enrollments.map(({ gradeKey, schoolClass }) => [toKey(schoolClass), gradeKey]),
      ),
      hasFamily: adults.length > 0,
    })),
  };
}
