import "server-only";
import { matching, tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { workInSchool } from "../access/work-in-school";
import {
  beginSchoolWork,
  delaySchoolWork,
  finishSchoolWork,
  hasDueSchoolWork,
  oweSchoolWork,
  takeDueSchoolWork,
} from "../due/school-due";
import { listWholePerson } from "../people/person-ids";
import { logDeletion } from "./deletion-log";
import { forgetChildMessages } from "./forget-child-messages";
import { forgetChildAndFamily } from "./forget-people";
import { forgetWork } from "./forget-work";
import { lockRecords, readHeld } from "./hold-records";
import { whyNotForget } from "./may-forget";

const KIND = "forgetChild";
/** For whoever asked to do it at once, before a sweep does it for them. */
const HEAD_START_MS = 10 * MS_PER_MINUTE;

/**
 * A family asks the school to forget its child, once they left. Their name, classes, grades and attendance
 * stay, since the school has to prove them. The rest is owed here and gone in a moment.
 */
export const forgetChildRecords = defineSchoolChange({
  alsoChanges: ["contacts", "notes", "work"],
  area: "exports",
  input: z.strictObject({ personId: uuidSchema() }),
  name: "forgetChildRecords",
  output: z.object({ schoolId: uuidSchema() }),
  run: async ({ db, now, school }, { personId }) => {
    const why = await whyNotForget(db, { now, personId, school });

    if (why) {
      return refuse(why);
    }

    const dueAt = new Date(now.getTime() + HEAD_START_MS);
    await oweSchoolWork(db, { dueAt, kind: KIND, rowId: personId });
    return { after: { forgotten: true }, before: null, output: { schoolId: school.id } };
  },
  target: ({ personId }) => ({ person: personId }),
});

type Child = { personId: string; schoolId: string };

/** The deletion itself. Run again after it died halfway, or on a restored backup, it ends in the same place. */
export async function deleteAboutChild({ personId, schoolId }: Child): Promise<void> {
  const now = new Date();

  const whose = await workInSchool(schoolId, async ({ db }) => {
    const ids = await listWholePerson(db, personId);
    const held = await readHeld(db, { now, schoolId });
    return { heldIds: held.ids.filter((id) => !ids.includes(id)), ids };
  });

  if (!whose) {
    return;
  }

  await forgetWork({ endedBefore: null, isBegun: true, now, personIds: whose.ids, schoolId });
  await forgetChildMessages({ ...whose, schoolId });
  await forgetChildAndFamily({ ...whose, now, schoolId });

  // A printed code still proves the course and the school, and says nothing of whose it was.
  await workInSchool(schoolId, ({ db }) =>
    db
      .update(tables.certificates)
      .set({ publicName: null })
      .where(matching.certificates({ holderId: { in: whose.ids } })),
  );
}

/** The last look, under the lock a hold takes. Whoever came back is left alone, and one that's held waits. */
async function beginForgetting({ personId, schoolId }: Child): Promise<boolean> {
  const work = { kind: KIND, rowId: personId } as const;
  const now = new Date();

  const mayGo = await workInSchool(schoolId, async ({ db, school }) => {
    await lockRecords(db, schoolId);
    const why = await whyNotForget(db, { now, personId, school });

    if (!why) {
      await beginSchoolWork(db, { ...work, now });
      return true;
    }

    await (why === "held"
      ? delaySchoolWork(db, { ...work, dueAt: new Date(now.getTime() + MS_PER_DAY) })
      : finishSchoolWork(db, work));

    return false;
  });

  return mayGo ?? false;
}

/** What's owed once a family asked. False when they came back or a hold came in since. */
export async function forgetChild(child: Child): Promise<boolean> {
  if (!(await beginForgetting(child))) {
    return false;
  }

  await logDeletion(child);
  await deleteAboutChild(child);

  await workInSchool(child.schoolId, ({ db }) =>
    finishSchoolWork(db, { kind: KIND, rowId: child.personId }),
  );

  return true;
}

export function hasChildrenToForget(now: Date): Promise<boolean> {
  return hasDueSchoolWork({ kind: KIND, now });
}

const BATCH = 50;

/** Those that died before their end. */
export async function forgetOwedChildren({ now = new Date() }: { now?: Date } = {}): Promise<void> {
  const due = await takeDueSchoolWork({ kind: KIND, limit: BATCH, now });

  for (const { rowId, schoolId } of due) {
    // oxlint-disable-next-line no-await-in-loop -- Each is many small transactions of its own.
    await forgetChild({ personId: rowId, schoolId });
  }
}

/**
 * Asked, written down and done in one go. What dies halfway is still owed: a sweep ends it, and `isGone`
 * says so.
 */
export async function forgetChildNow(
  sent: z.input<typeof forgetChildRecords.input>,
): Promise<SchoolAnswer<{ isGone: boolean }>> {
  const answer = await changeSchool(forgetChildRecords, sent);

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: isGone, error } = await safeAsync(() =>
    forgetChild({ personId: sent.personId, schoolId: answer.data.schoolId }),
  );

  if (error) {
    reportFailure("A student's records weren't deleted at once", { error, key: sent.personId });
  }

  return { data: { isGone: isGone ?? false }, status: "ready" };
}
