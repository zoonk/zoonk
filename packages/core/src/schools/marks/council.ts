import "server-only";
import { sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { shownNameSchema } from "../day/see-class";
import { getFullName } from "../day/shown-name";
import { heldOn } from "../day/their-subjects";
import { getAttendanceShare } from "../places/attendance";
import { findPassing } from "../places/passing-rule";
import { localizedSchema, scaleSchema } from "../places/place-schema";
import { getWords } from "../places/place-words";
import { wordsSchema } from "../places/place-words-schema";
import { findSchoolPlace } from "../schools/school-place";
import { toSchoolDay } from "../work/given-rows";
import { type BookSubject } from "./book-rows";
import { saveResult } from "./hold-subject";
import { DECISIONS, readYearEnds } from "./judge-year";
import { type MarkBook, readMarkBook } from "./read-mark-book";
import { shareYearAgain } from "./settle-year";

const MAX_WHY = 600;
const MOST_PRESENT = 60;
const ofClass = z.strictObject({ classId: uuidSchema() });
const wholeClass = ({ classId }: { classId: string }) => ({ wholeClass: classId });

const decisionSchema = z.object({
  is: z.enum(DECISIONS),
  on: z.iso.date(),
  present: z.array(z.string()),
  why: z.string(),
});

const subjectSchema = z.object({
  /** Where they started the year and where they ended it, when the two aren't the same. */
  from: z.number().nullable(),
  id: z.string(),
  name: localizedSchema,
  teacher: z.string().nullable(),
  to: z.number().nullable(),
  value: z.number().nullable(),
  words: z.string().nullable(),
});

const councilSchema = z.object({
  classId: z.string(),
  className: z.string(),
  languages: z.array(z.string()),
  /** The class's teachers and whoever leads, to say who was there. */
  mayDecide: z.boolean(),
  people: z.array(z.string()),
  place: z.string(),
  schoolId: z.string(),
  schoolName: z.string(),
  students: z.array(
    z.object({
      attendance: z.number().nullable(),
      decision: decisionSchema.nullable(),
      enrollmentId: z.string(),
      /** Their class's year was shared, so changing this takes a second step. */
      isShared: z.boolean(),
      name: shownNameSchema,
      /** What there is to choose beside passing. */
      other: z.enum(["failed", "recovery"]),
      personId: z.string(),
      scale: scaleSchema.nullable(),
      subjects: z.array(subjectSchema),
    }),
  ),
  today: z.iso.date(),
  words: wordsSchema,
  yearName: z.string(),
});

export type SeenCouncil = z.output<typeof councilSchema>;

/** Whether people decide together here, for anyone the rules would hold back. */
function hasCouncil({ rules, students }: MarkBook): boolean {
  return students.some(({ gradeKey: grade }) => {
    const passing = findPassing({ grade, rules });
    return passing?.kind === "marks" && passing.council;
  });
}

/** Who teaches in the class, by subject, and everyone who has the whole of it. */
async function readTeachers({ classId, db, now }: { classId: string; db: SchoolsDb; now: Date }) {
  const roles = await db.query.schoolRoles.findMany({
    orderBy: { id: "asc" },
    where: {
      AND: [
        heldOn(now),
        {
          OR: [
            { classId },
            { classSubject: { classId } },
            { reach: "school", role: { in: ["coordinator", "principal"] } },
          ],
        },
      ],
    },
    with: { person: true },
  });

  const nameOf = (role: (typeof roles)[number]) => getFullName(role.person);
  const ofClassId = roles.find((role) => role.reach === "schoolClass" && role.role === "teacher");

  return {
    ofSubject: (id: string) => {
      const role = roles.find(({ classSubjectId }) => classSubjectId === id) ?? ofClassId;
      return role ? nameOf(role) : null;
    },
    people: [...new Set(roles.map((role) => nameOf(role)))],
  };
}

function toSubjectSeen({
  book,
  personId,
  subject,
  teacher,
  value,
}: {
  book: MarkBook;
  personId: string;
  subject: BookSubject;
  teacher: string | null;
  value: number | null;
}) {
  const terms = book.rules.terms.map(({ key }) =>
    book.termOf(personId, { subjectKey: subject.key, termKey: key }),
  );

  const values = terms.flatMap((term) => term.value ?? []);
  const [first = null] = values;
  const last = values.at(-1) ?? null;
  const moved = values.length > 1 && first !== last;

  return {
    from: moved ? first : null,
    id: subject.id,
    name: subject.name,
    teacher,
    to: moved ? last : null,
    value,
    words: terms.flatMap(({ comment }) => comment ?? []).at(-1) ?? null,
  };
}

/** Only the students whose year the rules leave to people, with everything about it in sight. Null where nobody decides together. */
export const seeCouncil = defineSchoolRead({
  area: "marks",
  forChangers: true,
  input: ofClass,
  name: "seeCouncil",
  output: councilSchema.nullable(),
  run: async ({ db, may, now, school }, { classId }) => {
    const book = await readMarkBook({ classId, db, now, school });

    if (!hasCouncil(book)) {
      return null;
    }

    const { rules, subjects, year } = book;
    const [language = "en"] = rules.languages;
    const ends = await readYearEnds({ book, db });
    const teachers = await readTeachers({ classId, db, now });

    const open = ends.filter(
      ({ result, saved }) => result.councilMayDecide || (saved?.decided ?? null) !== null,
    );

    const rows = await db.query.termResults.findMany({
      columns: { id: true, updatedAt: true },
      where: { id: { in: open.flatMap(({ saved }) => saved?.id ?? []) } },
    });

    const decidedOn = new Map(
      rows.map(({ id, updatedAt }) => [id, toSchoolDay(updatedAt, school.timeZone)]),
    );

    return {
      classId,
      className: book.className,
      languages: rules.languages,
      mayDecide: year.state !== "closed" && may("see", "results"),
      people: teachers.people,
      place: rules.place,
      schoolId: school.id,
      schoolName: school.name,
      students: open.map(({ attendance, result, saved, student }) => ({
        attendance: attendance && getAttendanceShare(attendance),
        decision: saved?.decided
          ? {
              is: saved.decided,
              on: decidedOn.get(saved.id) ?? book.today,
              present: saved.present,
              why: saved.why ?? "",
            }
          : null,
        enrollmentId: student.enrollmentId,
        isShared: Boolean(saved?.studentSeesAt),
        name: student.name,
        other: result.outcome === "recovery" ? ("recovery" as const) : ("failed" as const),
        personId: student.personId,
        scale: student.scale,
        subjects: subjects.flatMap((subject) => {
          const judged = result.subjects.find(({ key }) => key === subject.key);

          return judged
            ? [
                toSubjectSeen({
                  book,
                  personId: student.personId,
                  subject,
                  teacher: teachers.ofSubject(subject.id),
                  value: judged.mark,
                }),
              ]
            : [];
        }),
      })),
      today: book.today,
      words: {
        ...getWords({ language, place: findSchoolPlace(school) }),
        ...rules.words[language],
      },
      yearName: year.name,
    };
  },
  target: wholeClass,
});

/**
 * What the teachers decided of one student's year, kept beside what the rules worked out, with who was there
 * and why. It can be decided again until the class's year is shared, and after that it's shared again.
 */
export const decideYear = defineSchoolChange({
  alsoChanges: ["people", "results"],
  area: "marks",
  input: ofClass.extend({
    decision: z.enum(DECISIONS),
    enrollmentId: uuidSchema(),
    /** Set once they know the student already has the year, which takes a second step to change. */
    isShared: z.literal(true).optional(),
    present: z.array(z.string().trim().min(1)).min(1).max(MOST_PRESENT),
    why: z.string().trim().min(1).max(MAX_WHY),
  }),
  name: "decideYear",
  needsSecondStep: ({ isShared }) => isShared === true,
  output: z.object({}),
  run: async (
    { db, may, now, school },
    { classId, decision, enrollmentId, isShared, present, why },
  ) => {
    if (!may("see", "results")) {
      return refuse("someoneAbove");
    }

    await db.execute(sql`SELECT id FROM school_classes WHERE id = ${classId}::uuid FOR UPDATE`);
    const book = await readMarkBook({ classId, db, now, school });
    const ends = await readYearEnds({ book, db });
    const end = ends.find(({ student }) => student.enrollmentId === enrollmentId);

    if (!end?.result.councilMayDecide) {
      return refuse("notTheirs");
    }

    if (end.saved?.studentSeesAt && !isShared) {
      return refuse("yearShared");
    }

    // A second exam is one more chance before the year ends, never after it.
    const isOffered =
      decision === "passed" ||
      (decision === end.result.outcome && !(end.isClosed && decision === "recovery"));

    if (!isOffered) {
      return refuse("notTheirs");
    }

    await saveResult(db, {
      classId,
      data: { decided: { outcome: decision }, present, why },
      place: { classSubjectId: null, enrollmentId, termKey: null },
    });

    await shareYearAgain({ db, enrollmentIds: [enrollmentId], now, school });
    const student = end.student.name.full;

    return {
      after: { decision, present: present.join(", "), student, why },
      before: { decision: end.saved?.decided ?? end.result.outcome, student },
      output: {},
    };
  },
  target: wholeClass,
});
