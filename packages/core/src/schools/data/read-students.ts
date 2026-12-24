import "server-only";
import { type SchoolArea } from "../access/areas";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { toFullName } from "../keys/key-students";
import { numbersSchema } from "../people/person-fields";
import { readName } from "../places/read-name";
import { ruleFor } from "../places/rule-for";
import { isMarked, showMark } from "../places/scale-values";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { readWorkText } from "../work/hand-in-task";
import { type RecordsAsked } from "./read-tables";

const BATCH = 40;

type Day = string;

export type StudentRecord = {
  adults: { contacts: string[]; name: string; relation: string }[];
  birthDate: Day | null;
  id: string;
  name: string;
  notes: { kind: string; on: Day; words: string }[];
  numbers: { kind: string; value: string }[];
  /** Newest first. */
  years: {
    className: string;
    /** Only the days they weren't simply there. */
    days: { day: Day; meaning: "excused" | "late" | "notExpected" | "present" | "unexcused"; reason: string }[];
    endsOn: Day | null;
    marks: { subject: string; term: string; title: string; value: string }[];
    rolls: number;
    startsOn: Day;
    work: {
      files: string[];
      on: Day;
      reply: string;
      subject: string;
      title: string;
      words: string;
    }[];
    year: string;
  }[];
};

const toDay = (date: Date): Day => date.toISOString().slice(0, "YYYY-MM-DD".length);

function readBatch(db: SchoolsDb, { after, asked }: { after: string | null; asked: RecordsAsked }) {
  const { personId, schoolId } = asked;

  return db.schoolPerson.findMany({
    include: {
      adults: { include: { adult: { include: { contacts: true } } } },
      merged: { select: { id: true } },
      notes: { orderBy: { happenedOn: "desc" } },
    },
    orderBy: { id: "asc" },
    take: BATCH,
    where: {
      enrollments: { some: {} },
      id: personId ? { equals: personId } : { gt: after ?? undefined },
      mergedIntoId: null,
      schoolId,
    },
  });
}

type Person = Awaited<ReturnType<typeof readBatch>>[number];

function readEnrollments(db: SchoolsDb, ids: readonly string[]) {
  return db.enrollment.findMany({
    include: {
      absentMarks: { include: { roll: { select: { day: true } } } },
      marks: {
        include: {
          column: {
            select: { classSubject: { select: { subjectKey: true } }, termKey: true, title: true },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      schoolClass: {
        select: { name: true, rolls: { select: { expected: true } }, year: true },
      },
      works: {
        include: {
          assignment: {
            select: { classSubject: { select: { subjectKey: true } }, title: true },
          },
        },
        orderBy: { startedAt: "asc" },
      },
    },
    orderBy: { startsOn: "desc" },
    where: { personId: { in: [...ids] } },
  });
}

type EnrolledRow = Awaited<ReturnType<typeof readEnrollments>>[number];
type MarkRow = EnrolledRow["marks"][number];

function toMarkText({
  grade,
  language,
  mark: { isExcused, level, number },
  rules,
}: {
  grade: string;
  language: string;
  mark: MarkRow;
  rules: YearRules;
}): string {
  if (isExcused) {
    return "";
  }

  if (number === null) {
    return level ?? "";
  }

  const scale = ruleFor({ grade, rules: rules.scales, stages: rules.stages });

  if (!isMarked(scale)) {
    return String(number);
  }

  const shown = showMark({ language, scale, value: number });
  return [shown.number, shown.label].filter(Boolean).join(" ");
}

function toYear({
  areas,
  isForFamily,
  language,
  row,
}: {
  areas: ReadonlySet<SchoolArea>;
  isForFamily: boolean;
  language: string;
  row: EnrolledRow;
}): StudentRecord["years"][number] {
  const { gradeKey: grade, schoolClass } = row;
  const rules = yearRulesSchema.parse(schoolClass.year.rules);
  const inWords = { language, languages: rules.languages };

  const toSubject = ({ subjectKey }: { subjectKey: string }) => {
    const subject = rules.subjects.find(({ key }) => key === subjectKey);
    return subject ? readName({ ...inWords, name: subject.name }) : subjectKey;
  };

  const toTerm = (termKey: string) => {
    const term = rules.terms.find(({ key }) => key === termKey);
    return term ? readName({ ...inWords, name: term.name }) : termKey;
  };

  return {
    className: schoolClass.name,
    days: areas.has("attendance")
      ? row.absentMarks
          .map(({ meaning, reason, roll }) => ({
            day: toDay(roll.day),
            meaning,
            reason: reason ?? "",
          }))
          .toSorted((a, b) => a.day.localeCompare(b.day))
      : [],
    endsOn: row.endsOn && toDay(row.endsOn),
    marks: areas.has("marks")
      ? row.marks.map((mark) => ({
          subject: toSubject(mark.column.classSubject),
          term: toTerm(mark.column.termKey),
          title: mark.column.title,
          value: toMarkText({ grade, language, mark, rules }),
        }))
      : [],
    rolls: areas.has("attendance")
      ? schoolClass.rolls.filter(({ expected }) => expected.includes(row.id)).length
      : 0,
    startsOn: toDay(row.startsOn),
    work: areas.has("work")
      ? row.works.map((work) => ({
          files: work.fileUrls,
          on: toDay(work.finishedAt ?? work.startedAt),
          // A teacher's words reach a family only once they reached the student.
          reply: isForFamily && !work.sentAt ? "" : (work.reply ?? ""),
          subject: toSubject(work.assignment.classSubject),
          title: work.assignment.title ?? "",
          words: readWorkText(work),
        }))
      : [],
    year: schoolClass.year.name,
  };
}

function toRecord({
  asked,
  enrollments,
  language,
  person,
}: {
  asked: RecordsAsked;
  enrollments: readonly EnrolledRow[];
  language: string;
  person: Person;
}): StudentRecord {
  const areas = new Set(asked.areas);
  const isForFamily = asked.personId !== null;
  const ids = new Set([person.id, ...person.merged.map(({ id }) => id)]);

  return {
    adults: areas.has("contacts")
      ? person.adults.map(({ adult, relation }) => ({
          // One adult's phone isn't the other's to have.
          contacts: isForFamily ? [] : adult.contacts.map(({ address }) => address),
          name: toFullName(adult),
          relation,
        }))
      : [],
    birthDate: person.birthDate && toDay(person.birthDate),
    id: person.id,
    name: toFullName(person),
    notes: person.notes
      .filter(({ area, familySees }) => (isForFamily ? familySees : areas.has(area)))
      .map(({ happenedOn, kind, words }) => ({
        kind,
        on: toDay(happenedOn),
        words: words ? unseal(words) : "",
      })),
    numbers: person.officialNumbers
      ? numbersSchema.parse(JSON.parse(unseal(person.officialNumbers)))
      : [],
    years: enrollments
      .filter(({ personId }) => ids.has(personId))
      .map((row) => toYear({ areas, isForFamily, language, row })),
  };
}

/** Everyone who ever studied there, a few at a time, each with all their years. */
export async function* readStudents({
  asked,
  language,
}: {
  asked: RecordsAsked;
  language: string;
}): AsyncGenerator<StudentRecord> {
  let after: string | null = null;

  do {
    const last: string | null = after;

    // oxlint-disable-next-line no-await-in-loop -- Each batch starts where the one before ended.
    const batch: StudentRecord[] | null = await workInSchool(asked.schoolId, async ({ db }) => {
      const people = await readBatch(db, { after: last, asked });
      const ids = people.flatMap(({ id, merged }) => [id, ...merged.map((other) => other.id)]);
      const enrollments = await readEnrollments(db, ids);
      return people.map((person) => toRecord({ asked, enrollments, language, person }));
    });

    yield* batch ?? [];
    after = batch?.length === BATCH ? (batch.at(-1)?.id ?? null) : null;
  } while (after);
}
