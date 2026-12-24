import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { inClassFrom } from "../people/enroll";
import { type GradeName } from "../places/read-grades";
import { type Comparable } from "./compare-people";
import { readClassName } from "./read-class-name";

export type OfficialNumber = { label: string; value: string };

/** A class's name as a list would say it, so "6A" here and "6º A" there are one. */
export function toClassKey(
  grades: GradeName[],
  { gradeKeys, name }: { gradeKeys: string[]; name: string },
): string {
  const pair = gradeKeys.length > 1 ? "grades" : "section";
  return readClassName({ gradeText: "", grades, pair, text: name })?.key ?? name;
}

export function openNumbers(sealed: string | null): OfficialNumber[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `toNumberFields` is the one that writes it.
  return sealed ? (JSON.parse(unseal(sealed)) as OfficialNumber[]) : [];
}

const PERSON = {
  birthDate: true,
  contacts: { select: { address: true } },
  familyName: true,
  givenName: true,
  id: true,
  officialNumbers: true,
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
  grades,
  today,
}: {
  db: SchoolsDb;
  grades: GradeName[];
  today: Date;
}) {
  const students = await db.schoolPerson.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      ...PERSON,
      _count: { select: { adults: true } },
      enrollments: {
        select: { gradeKey: true, schoolClass: { select: { gradeKeys: true, name: true } } },
        // A list made before a move says one class, and one made after it the other.
        where: { ...inClassFrom(db, today), schoolClass: { year: { state: "open" } } },
      },
    },
    where: { enrollments: { some: {} }, mergedIntoId: null },
  });

  const staff = await db.schoolPerson.findMany({
    orderBy: { createdAt: "asc" },
    select: PERSON,
    where: { mergedIntoId: null, roles: { some: { endsAt: null } } },
  });

  const years = await db.schoolYear.findMany({
    select: { classes: { select: { gradeKeys: true, name: true } }, state: true },
    where: { state: { not: "closed" } },
  });

  // A list goes into the year that's open, so its classes are read last and win over a draft's.
  const inOrder = years.toSorted((a, b) => Number(a.state === "open") - Number(b.state === "open"));

  return {
    classes: inOrder
      .flatMap(({ classes }) => classes)
      .map((one) => ({ gradeKeys: one.gradeKeys, key: toClassKey(grades, one) })),
    staff: staff.map((person) => ({ ...toComparable(person), classKeys: [] })),
    students: students.map(({ _count: { adults }, enrollments, ...person }) => ({
      ...toComparable(person),
      classKeys: enrollments.map(({ schoolClass }) => toClassKey(grades, schoolClass)),
      grades: Object.fromEntries(
        enrollments.map(({ gradeKey, schoolClass }) => [toClassKey(grades, schoolClass), gradeKey]),
      ),
      hasFamily: adults > 0,
    })),
  };
}
