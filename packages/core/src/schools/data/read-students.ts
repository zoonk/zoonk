import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { toFullName } from "../keys/key-students";
import { numbersSchema } from "../people/person-fields";
import { readName } from "../places/read-name";
import { ruleFor } from "../places/rule-for";
import { isMarked, showMark } from "../places/scale-values";
import { yearRulesSchema } from "../places/year-schema";
import { readWorkText } from "../work/hand-in-task";

const BATCH = 40;

export type StudentsAsked = {
  /** One child's, for a family that asked: only what it may read here. Null for the whole school. */
  personId: string | null;
  schoolId: string;
};

type Day = string;

export type StudentRecord = {
  adults: { contacts: string[]; name: string; relation: string }[];
  birthDate: Day | null;
  id: string;
  name: string;
  notes: { kind: string; on: Day; words: string }[];
  numbers: { label: string; value: string }[];
  /** Newest first. */
  years: {
    className: string;
    /** Only the days they weren't simply there. */
    days: {
      day: Day;
      meaning: "excused" | "late" | "notExpected" | "present" | "unexcused";
      reason: string;
    }[];
    endsOn: Day | null;
    /** Each term's result and what the teacher wrote about it. */
    results: { comment: string; subject: string; term: string; value: string }[];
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

function readBatch(
  db: SchoolsDb,
  { after, asked }: { after: string | null; asked: StudentsAsked },
) {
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
            select: {
              classSubject: { select: { subjectKey: true } },
              classSubjectId: true,
              termKey: true,
              title: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      results: { include: { classSubject: { select: { subjectKey: true } } } },
      schoolClass: { select: { name: true, rolls: { select: { expected: true } }, year: true } },
      works: {
        include: {
          assignment: { select: { classSubject: { select: { subjectKey: true } }, title: true } },
        },
        orderBy: { startedAt: "asc" },
      },
    },
    orderBy: { startsOn: "desc" },
    where: { personId: { in: [...ids] } },
  });
}

type EnrolledRow = Awaited<ReturnType<typeof readEnrollments>>[number];

type ResultRow = EnrolledRow["results"][number];

const calculatedSchema = z.object({ value: z.number().nullable() }).nullable();

/** How this year writes a number, a subject and a term. */
function getWriters({ language, row }: { language: string; row: EnrolledRow }) {
  const rules = yearRulesSchema.parse(row.schoolClass.year.rules);
  const scale = ruleFor({ grade: row.gradeKey, rules: rules.scales, stages: rules.stages });
  const inWords = { language, languages: rules.languages };

  return {
    toSubject: (subjectKey: string) => {
      const subject = rules.subjects.find(({ key }) => key === subjectKey);
      return subject ? readName({ ...inWords, name: subject.name }) : subjectKey;
    },
    toTerm: (termKey: string) => {
      const term = rules.terms.find(({ key }) => key === termKey);
      return term ? readName({ ...inWords, name: term.name }) : termKey;
    },
    toValue: (value: number | null | undefined) => {
      if (value === null || value === undefined) {
        return "";
      }

      const shown = isMarked(scale) ? showMark({ language, scale, value }) : null;
      return shown ? [shown.number, shown.label].filter(Boolean).join(" ") : String(value);
    },
  };
}

type Writers = ReturnType<typeof getWriters>;

/** A family reads a term's marks once its teacher shared them, and its hour came. */
function isShared(
  results: readonly ResultRow[],
  { classSubjectId, now, termKey }: { classSubjectId: string | null; now: Date; termKey: string },
): boolean {
  return results.some(
    (result) =>
      result.classSubjectId === classSubjectId &&
      result.termKey === termKey &&
      result.familySeesAt !== null &&
      result.familySeesAt <= now,
  );
}

function toMarks({
  isTheirs,
  row,
  writers: { toSubject, toTerm, toValue },
}: {
  isTheirs: (of: { classSubjectId: string | null; termKey: string }) => boolean;
  row: EnrolledRow;
  writers: Writers;
}) {
  return {
    marks: row.marks
      .filter(({ column }) => isTheirs(column))
      .map(({ column, isExcused, level, number }) => ({
        subject: toSubject(column.classSubject.subjectKey),
        term: toTerm(column.termKey),
        title: column.title,
        value: isExcused ? "" : (level ?? toValue(number)),
      })),
    results: row.results.flatMap(({ calculated, classSubject, classSubjectId, comment, termKey }) =>
      classSubject && termKey && isTheirs({ classSubjectId, termKey })
        ? [
            {
              comment: comment ?? "",
              subject: toSubject(classSubject.subjectKey),
              term: toTerm(termKey),
              value: toValue(calculatedSchema.parse(calculated)?.value),
            },
          ]
        : [],
    ),
  };
}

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
    on: toDay(work.finishedAt ?? work.startedAt),
    // A teacher's words reach a family only once they reached the student.
    reply: isForFamily && !work.sentAt ? "" : (work.reply ?? ""),
    subject: toSubject(work.assignment.classSubject.subjectKey),
    title: work.assignment.title ?? "",
    words: readWorkText(work),
  }));
}

function toYear({
  isForFamily,
  language,
  now,
  row,
}: {
  isForFamily: boolean;
  language: string;
  now: Date;
  row: EnrolledRow;
}): StudentRecord["years"][number] {
  const { schoolClass } = row;
  const writers = getWriters({ language, row });

  return {
    className: schoolClass.name,
    days: row.absentMarks
      .map(({ meaning, reason, roll }) => ({ day: toDay(roll.day), meaning, reason: reason ?? "" }))
      .toSorted((a, b) => a.day.localeCompare(b.day)),
    endsOn: row.endsOn && toDay(row.endsOn),
    ...toMarks({
      isTheirs: (of) => !isForFamily || isShared(row.results, { ...of, now }),
      row,
      writers,
    }),
    rolls: schoolClass.rolls.filter(({ expected }) => expected.includes(row.id)).length,
    startsOn: toDay(row.startsOn),
    work: toWork({ isForFamily, row, writers }),
    year: schoolClass.year.name,
  };
}

function toRecord({
  asked,
  enrollments,
  language,
  now,
  person,
}: {
  asked: StudentsAsked;
  enrollments: readonly EnrolledRow[];
  language: string;
  now: Date;
  person: Person;
}): StudentRecord {
  const isForFamily = asked.personId !== null;
  const ids = new Set([person.id, ...person.merged.map(({ id }) => id)]);

  return {
    // One adult's phone, or that there is one, isn't the other's to have.
    adults: isForFamily
      ? []
      : person.adults.map(({ adult, relation }) => ({
          contacts: adult.contacts.map(({ address }) => address),
          name: toFullName(adult),
          relation,
        })),
    birthDate: person.birthDate && toDay(person.birthDate),
    id: person.id,
    name: toFullName(person),
    notes: person.notes
      .filter(({ familySees }) => familySees || !isForFamily)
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
      .map((row) => toYear({ isForFamily, language, now, row })),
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
  const now = new Date();
  let after: string | null = null;

  do {
    const last: string | null = after;

    // oxlint-disable-next-line no-await-in-loop -- Each batch starts where the one before ended.
    const batch: StudentRecord[] | null = await workInSchool(asked.schoolId, async ({ db }) => {
      const people = await readBatch(db, { after: last, asked });
      const ids = people.flatMap(({ id, merged }) => [id, ...merged.map((other) => other.id)]);
      const enrollments = await readEnrollments(db, ids);
      return people.map((person) => toRecord({ asked, enrollments, language, now, person }));
    });

    yield* batch ?? [];
    after = batch?.length === BATCH ? (batch.at(-1)?.id ?? null) : null;
  } while (after);
}
