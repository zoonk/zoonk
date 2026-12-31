import { eq, foundRow, matching, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { inClassOn, listClassmates } from "../attendance/expected-students";
import { nameCoursesOf } from "../classes/name-courses";
import { localizedSchema } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { listFirstTests } from "../tests/first-test-for";
import { shownNameSchema } from "./see-class";
import { readTheirSubjects } from "./their-subjects";

const ofEnrollment = z.strictObject({ enrollmentId: uuidSchema() });

const classmateSchema = z.object({
  enrollmentId: z.string(),
  name: shownNameSchema,
  personId: z.string(),
});

const firstTestSchema = z.object({
  classSubjectId: z.string(),
  /** The one this student has. Null until somebody makes it. */
  own: z.object({ assignmentId: z.string(), isDone: z.boolean() }).nullable(),
  subjectKey: z.string(),
  subjectName: localizedSchema,
});

/** Someone joining a class that already began, and who could sit beside them. */
export const seeNewcomer = defineSchoolRead({
  area: "teaching",
  complete: async (seen) => ({ ...seen, firstTests: await nameCoursesOf(seen.firstTests) }),
  input: ofEnrollment,
  name: "seeNewcomer",
  output: z.object({
    beside: classmateSchema.nullable(),
    classId: z.string(),
    className: z.string(),
    classmates: z.array(classmateSchema),
    /** The class's first test in each subject this person teaches here, for whoever may give one. */
    firstTests: z.array(firstTestSchema),
    languages: z.array(z.string()),
    /** Whether this person also gives out the ways to sign in. */
    maySeeKeys: z.boolean(),
    /** Whether this person writes to families here. */
    mayWriteFamily: z.boolean(),
    name: shownNameSchema,
    personId: z.string(),
    schoolId: z.string(),
    startsOn: z.iso.date(),
  }),
  run: async ({ actor, db, may, now, school }, { enrollmentId }) => {
    const { besideId, classId, schoolClass, startsOn } = foundRow(
      await db.query.enrollments.findFirst({
        where: { id: enrollmentId },
        with: { schoolClass: { with: { subjects: true, year: true } } },
      }),
    );

    const { subjects, year } = schoolClass;
    const rules = yearRulesSchema.parse(year.rules);

    const students = await listClassmates({
      db,
      school,
      where: inClassOn({ classId, day: startsOn }),
    });

    const own = students.find((student) => student.enrollmentId === enrollmentId);

    if (!own) {
      throw new Error("A student is in their class on their first day.");
    }

    const classmates = students.filter((student) => student !== own);
    const mayGive = may("change", "work") && year.state === "open";

    const isTheirs = await readTheirSubjects({
      area: "work",
      classId,
      db,
      now,
      personId: actor.personId,
      school,
    });

    const firstTests = mayGive ? await listFirstTests({ classId, db, enrollmentId, now }) : [];
    const testOf = new Map(firstTests.map((test) => [test.classSubjectId, test]));

    return {
      beside: classmates.find((student) => student.enrollmentId === besideId) ?? null,
      classId,
      className: schoolClass.name,
      classmates,
      firstTests: orderSubjects(subjects, rules).flatMap(({ id, subjectKey }) => {
        const test = isTheirs(id) && testOf.get(id);

        return test
          ? [
              {
                classSubjectId: id,
                own: test.own,
                subjectKey,
                subjectName: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? {
                  en: subjectKey,
                },
              },
            ]
          : [];
      }),
      languages: rules.languages,
      maySeeKeys: may("see", "keys"),
      mayWriteFamily: school.keepsRecords && may("change", "messages"),
      name: own.name,
      personId: own.personId,
      schoolId: school.id,
      startsOn: toIsoDay(startsOn),
    };
  },
  target: ({ enrollmentId }) => ({ enrollment: enrollmentId }),
});

export type Newcomer = z.output<typeof seeNewcomer.output>;

/** Picks who sits beside them and shows them around. Null changes their mind. */
export const seatNewcomer = defineSchoolChange({
  area: "teaching",
  input: ofEnrollment.extend({ besideId: uuidSchema().nullable() }),
  name: "seatNewcomer",
  output: z.object({}),
  run: async ({ db, target }, { besideId, enrollmentId }) => {
    const { startsOn, ...before } = foundRow(
      await db.query.enrollments.findFirst({
        columns: { besideId: true, startsOn: true },
        where: { id: enrollmentId },
      }),
    );

    const inClass = inClassOn({ classId: target.classId ?? "", day: startsOn });

    const isClassmate =
      besideId === null ||
      (besideId !== enrollmentId &&
        (await db.$count(
          tables.enrollments,
          matching.enrollments({ ...inClass, id: besideId }),
        )) === 1);

    if (!isClassmate) {
      return refuse("notInClass");
    }

    foundRow(
      await db
        .update(tables.enrollments)
        .set({ besideId })
        .where(eq(tables.enrollments.id, enrollmentId))
        .returning({ id: tables.enrollments.id }),
    );

    return { after: { besideId }, before, output: {} };
  },
  target: ({ enrollmentId }) => ({ enrollment: enrollmentId }),
});
