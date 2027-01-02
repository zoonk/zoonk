import "server-only";
import { sendSchoolWayIn } from "@zoonk/auth/school-emails";
import { matching, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { SCHOOLS_URL } from "@zoonk/utils/url";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { letsInOn, letsStudentsIn } from "../access/lets-in";
import { workInSchool } from "../access/work-in-school";
import { type TakenWork, finishSchoolWork, oweSchoolWorks } from "../due/school-due";
import { startSendingMessages } from "../due/start-due-work";
import { getSchoolLanguage } from "../messages/read-message";
import { mustLetStudentsIn } from "./class-keys";
import { listKeyStudents } from "./key-students";

export const WAY_IN_WORK = "sendWayIn";

/** The page where a student types their own email. */
const WAY_IN_PATH = "/email";
const WAIT_MS = 10 * MS_PER_MINUTE;

/** Writes to every student of a class who has an email of their own, with the page they log in on. */
export const emailClass = defineSchoolChange({
  area: "keys",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "emailClass",
  output: z.object({ students: z.int() }),
  run: async ({ db, now, school }, { classId }) => {
    await mustLetStudentsIn({ classId, db, now, school });

    const isJustSent = await db.$count(
      tables.schoolHistories,
      matching.schoolHistories({
        capability: "emailClass",
        classId,
        createdAt: { gt: new Date(now.getTime() - WAIT_MS) },
      }),
    );

    if (isJustSent > 0) {
      return refuse("justSent");
    }

    const students = (await listKeyStudents({ classId, db, now, school })).filter(
      ({ emails }) => emails.length > 0,
    );

    if (students.length === 0) {
      return refuse("notFound");
    }

    await oweSchoolWorks(db, {
      dueAt: now,
      kind: WAY_IN_WORK,
      rowIds: students.flatMap(({ emails }) => emails.map(({ id }) => id)),
    });

    return {
      after: { students: students.length },
      before: null,
      output: { students: students.length },
    };
  },
  starts: () => startSendingMessages(),
  target: ({ classId }) => ({ class: classId }),
});

/** One student's, if the email is still theirs and would still let them in. It names nobody: it may be mistyped. */
export async function sendWayIn({
  rowId,
  schoolId,
}: Pick<TakenWork, "rowId" | "schoolId">): Promise<void> {
  const known = await workInSchool(schoolId, async ({ db, school }) => {
    const now = new Date();
    const email = await db.query.studentEmails.findFirst({ where: { id: rowId } });

    const enrollment =
      email &&
      (await letsStudentsIn({ db, now, school })) &&
      (await db.query.enrollments.findFirst({
        columns: { id: true },
        where: {
          ...letsInOn({ now, schools: [school] }),
          person: { OR: [{ id: email.personId }, { merged: { id: email.personId } }] },
        },
      }));

    return enrollment
      ? { email: email.address, language: getSchoolLanguage(school), school: school.name }
      : null;
  });

  if (known) {
    await sendSchoolWayIn({ ...known, url: `${SCHOOLS_URL}${WAY_IN_PATH}` });
  }

  await workInSchool(schoolId, ({ db }) => finishSchoolWork(db, { kind: WAY_IN_WORK, rowId }));
}
