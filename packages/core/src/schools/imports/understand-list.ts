import { normalizeString } from "@zoonk/utils/string";
import { type Place } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { type ExistingClass, listGradeDoubts, makeClassBook } from "./class-book";
import { type Comparable } from "./compare-people";
import { findSamePeople, makeGroups } from "./find-same-people";
import { type ListTable, findTables } from "./find-tables";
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
import { getUsualDayOrder } from "./read-dates";
import { type ListColumn } from "./read-heading";
import { type ListSheet } from "./read-list";
import { type ReadRow, readPeople } from "./read-people";
import { findFirstName } from "./read-person-name";
import { settleColumns } from "./settle-columns";
import {
  findEmailDoubt,
  joinContacts,
  settleEmails,
  whoseEmails,
  withEmails,
} from "./whose-emails";

export type UnderstoodList = {
  adults: ListAdult[];
  classes: ListClass[];
  doubts: {
    classes: ClassDoubt[];
    /** One of the emails nobody said whose they are, in a list with children old enough for their own. */
    emails: string | null;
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

/** What someone, or the model, said a heading we don't know means. */
export type ChosenColumns = Record<string, ListColumn>;

type Existing = {
  classes?: ExistingClass[];
  staff: Comparable[];
  students: (Comparable & { grades?: Record<string, string> })[];
};

/** A country we haven't prepared still says which language its lists are in. */
export function getListLanguage({ code, languages, prepared }: Place): string {
  const [first = "en"] = languages;
  return prepared ? first : new Intl.Locale(`und-${code.slice(0, 2)}`).maximize().language;
}

export function applyChosen(table: ListTable, chosen: ChosenColumns): ListTable {
  return {
    ...table,
    columns: table.columns.map((column) => ({
      ...column,
      meaning: column.meaning ?? chosen[column.heading] ?? null,
    })),
  };
}

export function readFirstNames(tables: ListTable[]): Set<string> {
  const names = tables.flatMap(({ columns, rows }) =>
    columns
      .filter(({ meaning }) => meaning && ["givenName", "name"].includes(meaning.what))
      .flatMap(({ index }) => rows.map(({ cells }) => findFirstName(cells[index] ?? ""))),
  );

  return new Set(names.filter((name) => name !== null));
}

function unique<T>(items: readonly T[], toKey: (item: T) => string): T[] {
  const seen = new Set<string>();

  return items.filter((item) => {
    const isNew = !seen.has(toKey(item));
    seen.add(toKey(item));
    return isNew;
  });
}

type AnyPerson = Pick<
  ListStudent,
  "birthDate" | "calledName" | "contacts" | "familyName" | "givenName" | "id" | "languages" | "rows"
> & { numbers: ListStudent["numbers"] };

/** Lines about one person become one, and each keeps the first answer any of them gave. */
function joinPerson<T extends AnyPerson>(id: string, [first, ...others]: [T, ...T[]]): T {
  const same = [first, ...others];

  // "Maya J. Singh" says more than "Maya Singh".
  const fullest = same.toSorted(
    (one, other) =>
      `${other.givenName}${other.familyName ?? ""}`.length -
      `${one.givenName}${one.familyName ?? ""}`.length,
  )[0];

  return {
    ...first,
    birthDate: same.find(({ birthDate }) => birthDate)?.birthDate ?? null,
    calledName: same.find(({ calledName }) => calledName)?.calledName ?? null,
    contacts: joinContacts(same.flatMap(({ contacts }) => contacts)),
    familyName: fullest?.familyName ?? null,
    givenName: fullest?.givenName ?? first.givenName,
    id,
    languages: [...new Set(same.flatMap(({ languages }) => languages))],
    numbers: unique(
      same.flatMap(({ numbers }) => numbers),
      ({ label }) => label,
    ),
    rows: same.flatMap(({ rows }) => rows),
  };
}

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

/**
 * Who is in a school's list, and what only a person can tell. It decides the same way each time, so an
 * answer is the list read again with it, and nothing is saved here.
 */
export function understandList({
  answers: given,
  chosen = {},
  existing = { staff: [], students: [] },
  place,
  sheets,
  today,
}: {
  answers: ListAnswers;
  chosen?: ChosenColumns;
  /** People the school has already, by the ids they have there. */
  existing?: Existing;
  place: Place;
  sheets: ListSheet[];
  today: string;
}): UnderstoodList {
  const answers = { ...given, emails: whoseEmails({ answers: given, place }) };
  const grades = listGradeNames(place.stages);
  const language = getListLanguage(place);
  const tables = findTables({ grades, sheets }).map((table) => applyChosen(table, chosen));
  const settled = tables.map((table) => settleColumns({ grades, table }));

  const context = {
    answers,
    firstNames: readFirstNames(tables),
    language,
    place: place.code,
    today,
    usualOrder: getUsualDayOrder({ country: place.code, language }),
  };

  const read = settled.map((table) => readPeople({ context, table }));

  const book = makeClassBook({
    answers,
    existing: existing.classes ?? [],
    place,
    said: read.flatMap((part) => part.rows.flatMap(({ classes }) => classes)),
    students: read.flatMap((part) =>
      part.rows.flatMap(({ classes, student, teacher }) =>
        student ? classes.map((one) => ({ ...one, rollNumber: student.rollNumber, teacher })) : [],
      ),
    ),
  });

  const rows = read
    .flatMap((part) => part.rows)
    .map((row) => {
      const said = row.student && row.classes.length === 0 ? book.rest : row.classes;
      const inClasses = said.flatMap((one) => book.add(one, { isStaff: !row.student }) ?? []);
      return { ...row, classKeys: [...new Set(inClasses.map(({ key }) => key))], inClasses };
    });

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
      const offered = book.classes.get(key)?.gradeKeys ?? [];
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

  const classes = [...book.classes.values()];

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
      noClass: allStudents.filter(({ classKeys }) => classKeys.length === 0).length,
      pair: book.pairDoubt,
      rows: read.flatMap(({ doubts }) => doubts),
      samePerson: [...sameStudents.doubts, ...sameStaff.doubts],
      sharedName: book.nameDoubt,
    },
    left: read.reduce((sum, part) => sum + part.left, 0),
    leftOut: [...new Set(settled.flatMap(({ leftOut }) => leftOut))],
    staff: allStaff,
    students: allStudents,
    unreadPhones: [...new Set(read.flatMap(({ unreadPhones }) => unreadPhones))],
  };
}
