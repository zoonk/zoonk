import { normalizeString } from "@zoonk/utils/string";
import { type Place } from "../places/find-place";
import { type ExistingClass, listGradeDoubts } from "./class-book";
import { type Comparable } from "./compare-people";
import { type Judge, findSamePeople, makeGroups } from "./find-same-people";
import { joinContacts, joinPerson, unique } from "./join-lines";
import {
  type ClassDoubt,
  type GradeDoubt,
  type ListAdult,
  type ListAnswers,
  type ListClass,
  type ListStaff,
  type ListStudent,
  type PairDoubt,
  type RowDoubt,
  type SamePersonDoubt,
} from "./list-contract";
import { type ReadRow } from "./read-people";
import { findEmailDoubt, settleEmails, withEmails } from "./whose-emails";

export type UnderstoodList = {
  adults: ListAdult[];
  classes: ListClass[];
  doubts: {
    classes: ClassDoubt[];
    /** One of the emails nobody said whose they are, in a list with children old enough for their own. */
    emails: string | null;
    language: boolean;
    grades: GradeDoubt[];
    /** Students with no class in the list. */
    noClass: number;
    pair: PairDoubt | null;
    rows: RowDoubt[];
    samePerson: SamePersonDoubt[];
    /** "Red" beside several grades, with nothing to say if it's one class. */
    sharedName: PairDoubt | null;
  };
  /** How many lines are of people who left. */
  left: number;
  /** Headings we bring nothing from. */
  leftOut: string[];
  staff: ListStaff[];
  students: ListStudent[];
  unreadPhones: string[];
};

/** Who the school has already, by the ids they have there. */
export type ExistingPeople = {
  classes?: ExistingClass[];
  staff: Comparable[];
  students: (Comparable & { grades?: Record<string, string> })[];
};

/** A line with the classes it puts its person in, and the grade it gives them in each. */
type PlacedRow = ReadRow & {
  classKeys: string[];
  inClasses: { grade: string | null; key: string }[];
};

/** A list whose every line was read, before two lines about one person are one. */
export type PlacedList = {
  classes: ListClass[];
  doubts: {
    language: boolean;
    pair: PairDoubt | null;
    rows: RowDoubt[];
    sharedName: PairDoubt | null;
  };
  left: number;
  leftOut: string[];
  rows: PlacedRow[];
  unreadPhones: string[];
};

function groupById<T extends { id: string }>(
  people: T[],
  find: (id: string) => string,
): [string, [T, ...T[]]][] {
  const groups = new Map<string, [T, ...T[]]>();

  for (const person of people) {
    const id = find(person.id);
    const group = groups.get(id);

    if (group) {
      group.push(person);
    } else {
      groups.set(id, [person]);
    }
  }

  return [...groups];
}

function toAdultKeys({ contacts, familyName, givenName }: ListAdult): string[] {
  const name = normalizeString([givenName, familyName].filter(Boolean).join(" "));
  return contacts.map(({ address }) => `${name} ${address}`);
}

/** Brothers and sisters share a mother when her name and her phone are the same. */
function joinAdults(rows: { adults: ReadRow["adults"]; studentId: string }[]) {
  const groups = makeGroups();
  const known = new Map<string, string>();

  const all = rows.flatMap(({ adults, studentId }) =>
    adults.map(({ adult, relation }) => ({ adult, relation, studentId })),
  );

  for (const { adult, studentId } of all) {
    const name = normalizeString([adult.givenName, adult.familyName].filter(Boolean).join(" "));

    // "Mother" and "Guardian" of one child with one name are one person.
    for (const key of [`${studentId} ${name}`, ...toAdultKeys(adult)]) {
      const same = known.get(key);

      if (same) {
        groups.join(same, adult.id);
      } else {
        known.set(key, adult.id);
      }
    }
  }

  const adults = groupById(
    all.map(({ adult }) => adult),
    (id) => groups.topOf(id),
  ).map(([id, [first, ...others]]) => ({
    ...first,
    contacts: joinContacts([first, ...others].flatMap(({ contacts }) => contacts)),
    id,
    languages: [...new Set([first, ...others].flatMap(({ languages }) => languages))],
    rows: [first, ...others].flatMap((adult) => adult.rows),
  }));

  const links = all.map(({ adult, relation, studentId }) => ({
    adultId: groups.topOf(adult.id),
    relation,
    studentId,
  }));

  return { adults, links: unique(links, ({ adultId, studentId }) => `${studentId} ${adultId}`) };
}

/** Whose the lines are: who is one person, whom the school has already, and what's still to ask. */
export function settlePeople({
  answers,
  existing,
  judge,
  place,
  read: { classes, doubts, rows, ...read },
}: {
  answers: ListAnswers;
  existing: ExistingPeople;
  /** What this kind of list says of two people beyond what every list does. */
  judge?: Judge;
  place: Place;
  read: PlacedList;
}): UnderstoodList {
  const byKey = new Map(classes.map((one) => [one.key, one]));

  const students = rows.flatMap(({ adults, classKeys, inClasses, student }) =>
    student ? [{ ...student, adultRows: adults, classKeys, inClasses }] : [],
  );

  const staff = rows.flatMap(({ classKeys, staff: person }) => {
    if (!person) {
      return [];
    }

    const { subjects, ...teacher } = person;
    return [{ ...teacher, teaches: [{ classKeys, subjects }] }];
  });

  const sameStudents = findSamePeople({
    answers: answers.samePerson,
    here: existing.students,
    judge,
    listed: students.map((student) => withEmails(student)),
  });

  const sameStaff = findSamePeople({
    answers: answers.samePerson,
    here: existing.staff,
    // One teacher has many classes, so a different one doesn't tell two apart.
    listed: staff.map((person) => ({ ...person, classKeys: [] })),
  });

  const joined = groupById(students, (id) => sameStudents.groups.topOf(id));

  const { adults, links } = joinAdults(
    joined.map(([studentId, same]) => ({
      adults: same.flatMap(({ adultRows }) => adultRows),
      studentId,
    })),
  );

  const linksOf = Map.groupBy(links, ({ studentId }) => studentId);

  const hereById = new Map(existing.students.map((student) => [student.id, student]));

  const everyone = joined.map(([id, same]) => {
    const { adultRows: _adults, inClasses: _classes, ...person } = joinPerson(id, same);
    const classKeys = [...new Set(same.flatMap((one) => one.classKeys))];
    const picked = same.flatMap(({ id: row }) => answers.rows[row]?.gradeKey ?? []);

    /** The class's only one, what the list or somebody said of them, then the one they're in here. */
    const findGrade = (key: string): string | null => {
      const offered = byKey.get(key)?.gradeKeys ?? [];
      const said = same.flatMap(({ inClasses }) => inClasses).filter((one) => one.key === key);

      const theirs = [
        ...said.map(({ grade }) => grade),
        ...picked,
        hereById.get(id)?.grades?.[key],
      ];

      const [only, ...others] = offered;

      return others.length === 0
        ? (only ?? null)
        : (theirs.find((grade) => grade && offered.includes(grade)) ?? null);
    };

    return {
      ...person,
      adults: (linksOf.get(id) ?? []).map(({ adultId, relation }) => ({ adultId, relation })),
      classKeys,
      emails: [...new Set(same.flatMap(({ emails }) => emails))],
      grades: Object.fromEntries(classKeys.map((key) => [key, findGrade(key)])),
      homeAddress: same.find(({ homeAddress }) => homeAddress)?.homeAddress ?? null,
      rollNumber: same.find(({ rollNumber }) => rollNumber)?.rollNumber ?? null,
      unsaid: same.flatMap(({ unsaid }) => unsaid),
    };
  });

  const allStudents: ListStudent[] = settleEmails(everyone, adults);

  const allStaff = groupById(staff, (id) => sameStaff.groups.topOf(id)).map(([id, same]) => ({
    ...joinPerson(id, same),
    role: same.find(({ role }) => role)?.role ?? null,
    // Math in 6A and science in 6B stay two lines: together they'd be both in each.
    teaches: same.flatMap(({ teaches }) => teaches),
  }));

  return {
    adults,
    classes,
    doubts: {
      classes: classes
        .filter(({ gradeKeys }) => gradeKeys.length === 0)
        .map(({ key, name }) => ({
          key,
          name,
          students: allStudents.filter(({ classKeys }) => classKeys.includes(key)).length,
        })),
      emails: findEmailDoubt({ answers, place, students: everyone }),
      grades: listGradeDoubts({ classes, students: allStudents }),
      language: doubts.language,
      noClass: allStudents.filter(({ classKeys }) => classKeys.length === 0).length,
      pair: doubts.pair,
      rows: doubts.rows,
      samePerson: [...sameStudents.doubts, ...sameStaff.doubts],
      sharedName: doubts.sharedName,
    },
    left: read.left,
    leftOut: read.leftOut,
    staff: allStaff,
    students: allStudents,
    unreadPhones: read.unreadPhones,
  };
}
