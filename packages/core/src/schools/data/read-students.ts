import "server-only";
import { type Filter } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { compareStays } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { unseal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { getFullName } from "../day/shown-name";
import { numbersSchema } from "../people/person-fields";
import { yearRulesSchema } from "../places/year-schema";
import { readWorkText } from "../work/hand-in-task";
import { EARLY_CHECK } from "../writing/early-writing";
import { type FamilyMarks, readFamilyMarks } from "./family-marks";
import { type RecordMark, type RecordResult, type Writers, getWriters } from "./record-writers";
import { listClosedMarks, toSchoolMarks } from "./school-marks";

const BATCH = 40;

export type StudentsAsked = {
  /** One child's, for a family that asked: only what it may read here. Null for the whole school. */
  personId: string | null;
  schoolId: string;
};

export type StudentRecord = {
  adults: { contacts: string[]; name: string; relation: string }[];
  birthDate: string | null;
  /** Never in a family's own copy: one adult may not know where the other lives with them. */
  homeAddress: string | null;
  id: string;
  name: string;
  notes: { kind: string; on: string; words: string }[];
  numbers: { label: string; value: string }[];
  /** Newest first. */
  years: {
    className: string;
    /** Only the days they weren't simply there. */
    days: {
      day: string;
      meaning: "excused" | "late" | "notExpected" | "present" | "unexcused";
      reason: string;
    }[];
    endsOn: string | null;
    /** Each term's result and what the teacher wrote about it. */
    results: RecordResult[];
    marks: RecordMark[];
    rolls: number;
    startsOn: string;
    work: {
      files: string[];
      on: string;
      reply: string;
      subject: string;
      title: string;
      words: string;
    }[];
    year: string;
  }[];
};

/** What's about a person and no class of theirs, which a record joined to theirs keeps. */
const ABOUT_THEM = {
  adults: { with: { adult: { with: { contacts: true } } } },
  notes: true,
} as const;

function readBatch(
  db: SchoolsDb,
  { after, asked }: { after: string | null; asked: StudentsAsked },
) {
  const { personId, schoolId } = asked;

  return db.query.schoolPeople.findMany({
    limit: BATCH,
    orderBy: { id: "asc" },
    where: {
      mergedIntoId: { isNull: true },
      schoolId,
      ...(personId ? { id: personId } : after && { id: { gt: after } }),
    },
    with: { ...ABOUT_THEM, merged: { columns: { id: true }, with: ABOUT_THEM } },
  });
}

type Person = Awaited<ReturnType<typeof readBatch>>[number];

/** How a child writes is its teacher's to look at, until the family is shown that page. */
const FAMILY_MAY_READ = {
  OR: [{ sentAt: { isNotNull: true } }, { NOT: { assignment: EARLY_CHECK } }],
} satisfies Filter<"works">;

function readEnrollments(
  db: SchoolsDb,
  { ids, isForFamily }: { ids: readonly string[]; isForFamily: boolean },
) {
  return db.query.enrollments.findMany({
    orderBy: { startsOn: "desc" },
    where: { personId: { in: [...ids] } },
    with: {
      absentMarks: { with: { roll: { columns: { day: true } } } },
      marks: {
        orderBy: { createdAt: "asc" },
        with: {
          column: {
            columns: { classSubjectId: true, key: true, termKey: true, title: true },
            with: { classSubject: { columns: { subjectKey: true } } },
          },
        },
      },
      results: { with: { classSubject: { columns: { subjectKey: true } } } },
      schoolClass: {
        columns: { name: true },
        with: { rolls: { columns: { expected: true } }, year: true },
      },
      works: {
        orderBy: { startedAt: "asc" },
        where: isForFamily ? FAMILY_MAY_READ : {},
        with: {
          assignment: {
            columns: { title: true },
            with: { classSubject: { columns: { subjectKey: true } } },
          },
        },
      },
    },
  });
}

export type EnrolledRow = Awaited<ReturnType<typeof readEnrollments>>[number];

function toWork({
  isForFamily,
  row: { works },
  writers: { toSubject },
}: {
  isForFamily: boolean;
  row: EnrolledRow;
  writers: Writers;
}): StudentRecord["years"][number]["work"] {
  return works.map((work) => ({
    files: work.fileUrls,
    on: toIsoDay(work.finishedAt ?? work.startedAt),
    // A teacher's words reach a family only once they reached the student.
    reply: isForFamily && !work.sentAt ? "" : (work.reply ?? ""),
    subject: toSubject(work.assignment.classSubject.subjectKey),
    title: work.assignment.title ?? "",
    words: readWorkText(work),
  }));
}

type Year = StudentRecord["years"][number];

function toYear({
  isForFamily,
  marks,
  row,
  writers,
}: {
  isForFamily: boolean;
  marks: FamilyMarks;
  row: EnrolledRow;
  writers: Writers;
}): Year {
  const { schoolClass } = row;

  return {
    className: schoolClass.name,
    days: row.absentMarks
      .map(({ meaning, reason, roll }) => ({
        day: toIsoDay(roll.day),
        meaning,
        reason: reason ?? "",
      }))
      .toSorted((a, b) => a.day.localeCompare(b.day)),
    endsOn: row.endsOn && toIsoDay(row.endsOn),
    ...marks,
    rolls: schoolClass.rolls.filter(({ expected }) => expected.includes(row.id)).length,
    startsOn: toIsoDay(row.startsOn),
    work: toWork({ isForFamily, row, writers }),
    year: schoolClass.year.name,
  };
}

/** The last class of each year answers for all of that year's marks, and an extra one for its own. */
function answersForYear(row: EnrolledRow, enrollments: readonly EnrolledRow[]): boolean {
  const same = enrollments
    .toSorted(compareStays)
    .findLast(
      ({ classId, endsOn, kind, personId, schoolClass, startsOn }) =>
        personId === row.personId &&
        (endsOn === null || endsOn >= startsOn) &&
        kind === row.kind &&
        (kind === "main"
          ? schoolClass.year.id === row.schoolClass.year.id
          : classId === row.classId),
    );

  return same?.id === row.id;
}

/** Every year of a few students, the newest first, with the marks whoever takes it may read. */
async function readYears({
  db,
  enrollments,
  isForFamily,
  language,
  now,
  school,
}: {
  db: SchoolsDb;
  enrollments: readonly EnrolledRow[];
  isForFamily: boolean;
  language: string;
  now: Date;
  school: SchoolFacts;
}): Promise<{ personId: string; year: Year }[]> {
  const closedMarks = listClosedMarks(enrollments);
  const years: { personId: string; year: Year }[] = [];

  for (const row of enrollments) {
    const rules = yearRulesSchema.parse(row.schoolClass.year.rules);
    const writers = getWriters({ gradeKey: row.gradeKey, language, rules });

    const marks = isForFamily
      ? // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection, and one child has few years.
        await readFamilyMarks({
          db,
          isLast: answersForYear(row, enrollments),
          now,
          place: row,
          school,
          writers,
        })
      : toSchoolMarks({ closedMarks, row, writers });

    years.push({ personId: row.personId, year: toYear({ isForFamily, marks, row, writers }) });
  }

  return years;
}

function toRecord({
  isForFamily,
  person,
  years,
}: {
  isForFamily: boolean;
  person: Person;
  years: Awaited<ReturnType<typeof readYears>>;
}): StudentRecord {
  const records = [person, ...person.merged];
  const ids = new Set(records.map(({ id }) => id));
  const links = records.flatMap(({ adults }) => adults);

  return {
    // One adult's phone, or that there is one, isn't the other's to have.
    adults: isForFamily
      ? []
      : [...new Map(links.map((link) => [link.adultId, link])).values()].map(
          ({ adult, relation }) => ({
            contacts: adult.contacts.map(({ address }) => address),
            name: getFullName(adult),
            relation,
          }),
        ),
    birthDate: person.birthDate && toIsoDay(person.birthDate),
    homeAddress: !isForFamily && person.homeAddress ? unseal(person.homeAddress) : null,
    id: person.id,
    name: getFullName(person),
    notes: records
      .flatMap(({ notes }) => notes)
      .filter(({ familySees }) => familySees || !isForFamily)
      .toSorted((a, b) => b.happenedOn.getTime() - a.happenedOn.getTime())
      .map(({ happenedOn, kind, words }) => ({
        kind,
        on: toIsoDay(happenedOn),
        words: words ? unseal(words) : "",
      })),
    numbers: person.officialNumbers
      ? numbersSchema.parse(JSON.parse(unseal(person.officialNumbers)))
      : [],
    years: years.filter(({ personId }) => ids.has(personId)).map(({ year }) => year),
  };
}

/** Everyone who ever studied there, a few at a time, each with all their years. */
export async function* readStudents({
  asked,
  language,
}: {
  asked: StudentsAsked;
  language: string;
}): AsyncGenerator<StudentRecord> {
  const isForFamily = asked.personId !== null;
  const now = new Date();
  let after: string | null = null;

  do {
    const last: string | null = after;

    // oxlint-disable-next-line no-await-in-loop -- Each batch starts where the one before ended.
    const batch = await workInSchool(asked.schoolId, async ({ db, school }) => {
      const people = await readBatch(db, { after: last, asked });
      const ids = people.flatMap(({ id, merged }) => [id, ...merged.map((other) => other.id)]);
      const enrollments = await readEnrollments(db, { ids, isForFamily });
      const years = await readYears({ db, enrollments, isForFamily, language, now, school });

      return {
        next: people.length === BATCH ? (people.at(-1)?.id ?? null) : null,
        // An adult has a page of a school and no years there.
        students: people
          .map((person) => toRecord({ isForFamily, person, years }))
          .filter((student) => student.years.length > 0),
      };
    });

    yield* batch?.students ?? [];
    after = batch?.next ?? null;
  } while (after);
}
