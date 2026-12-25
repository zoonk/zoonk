import { eq, foundRow, matching, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { inClassOn, listClassmates } from "../attendance/expected-students";
import { shownNameSchema } from "./see-class";

const ofEnrollment = z.strictObject({ enrollmentId: uuidSchema() });

const classmateSchema = z.object({ enrollmentId: z.string(), name: shownNameSchema });

/** Someone joining a class that already began, and who could sit beside them. */
export const seeNewcomer = defineSchoolRead({
  area: "teaching",
  input: ofEnrollment,
  name: "seeNewcomer",
  output: z.object({
    beside: classmateSchema.nullable(),
    classId: z.string(),
    className: z.string(),
    classmates: z.array(classmateSchema),
    /** Whether this person also gives out the ways to sign in. */
    maySeeKeys: z.boolean(),
    /** Whether this person writes to families here. */
    mayWriteFamily: z.boolean(),
    name: shownNameSchema,
    personId: z.string(),
    schoolId: z.string(),
    startsOn: z.iso.date(),
  }),
  run: async ({ db, may, school }, { enrollmentId }) => {
    const { besideId, classId, schoolClass, startsOn } = foundRow(
      await db.query.enrollments.findFirst({
        where: { id: enrollmentId },
        with: { schoolClass: true },
      }),
    );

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

    return {
      beside: classmates.find((student) => student.enrollmentId === besideId) ?? null,
      classId,
      className: schoolClass.name,
      classmates,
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
