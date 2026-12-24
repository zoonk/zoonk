import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { workInSchool } from "../access/work-in-school";
import {
  delaySchoolWork,
  finishSchoolWork,
  oweSchoolWork,
  takeDueSchoolWork,
} from "../due/school-due";
import { listWholePerson } from "../people/person-ids";
import { logDeletion } from "./deletion-log";
import { forgetMessages } from "./forget-messages";
import { forgetAboutPeople } from "./forget-people";
import { forgetWork } from "./forget-work";
import { readHeld } from "./hold-records";

/** They still study there, or someone needs their records kept. Asked again right before anything goes. */
async function findWhyNot(
  db: SchoolsDb,
  { now, personId }: { now: Date; personId: string },
): Promise<"held" | "notFound" | "stillHere" | null> {
  const ids = await listWholePerson(db, personId);
  const classes = await db.enrollment.findMany({ where: { personId: { in: ids } } });

  // An adult never studied here, and their records aren't a child's to forget.
  if (classes.length === 0) {
    return "notFound";
  }

  if (classes.some(({ endsOn }) => endsOn === null)) {
    return "stillHere";
  }

  const held = await readHeld(db, now);
  return held.everyone || ids.some((id) => held.ids.includes(id)) ? "held" : null;
}

/**
 * A family asks the school to forget its child, once they left. Their name, classes, grades and attendance
 * stay, since the school has to prove them. The rest is owed here and gone in a moment.
 */
export const forgetChildRecords = defineSchoolChange({
  alsoChanges: ["contacts", "notes", "work"],
  area: "exports",
  input: z.strictObject({ personId: uuidSchema() }),
  name: "forgetChildRecords",
  notOnPhone: "records",
  output: z.object({ schoolId: uuidSchema() }),
  run: async ({ db, now, school }, { personId }) => {
    const why = await findWhyNot(db, { now, personId });

    if (why) {
      return refuse(why);
    }

    await oweSchoolWork(db, { dueAt: now, kind: "forgetChild", rowId: personId });
    return { after: { forgotten: true }, before: null, output: { schoolId: school.id } };
  },
  target: ({ personId }) => ({ person: personId }),
});

type Child = { personId: string; schoolId: string };

/** The deletion itself. Run again after it died halfway, or on a restored backup, it ends in the same place. */
export async function deleteAboutChild({ personId, schoolId }: Child): Promise<void> {
  const ids = (await workInSchool(schoolId, ({ db }) => listWholePerson(db, personId))) ?? [];

  await forgetWork({ endedBefore: null, heldIds: [], personIds: ids, schoolId });
  await forgetMessages({ aboutIds: ids, before: new Date(), heldIds: [], schoolId });
  await forgetAboutPeople({ heldIds: [], ids, schoolId });
}

/** What's owed once a family asked, unless they came back or a hold came in since. */
export async function forgetChild({ personId, schoolId }: Child): Promise<void> {
  const work = { kind: "forgetChild", rowId: personId } as const;
  const now = new Date();
  const why = await workInSchool(schoolId, ({ db }) => findWhyNot(db, { now, personId }));

  if (why === "held") {
    await workInSchool(schoolId, ({ db }) =>
      delaySchoolWork(db, { ...work, dueAt: new Date(now.getTime() + MS_PER_DAY) }),
    );

    return;
  }

  if (!why) {
    await logDeletion({ personId, schoolId });
    await deleteAboutChild({ personId, schoolId });
  }

  await workInSchool(schoolId, ({ db }) => finishSchoolWork(db, work));
}

const BATCH = 50;

/** Those that died before their end, for the nightly sweep. */
export async function forgetOwedChildren({ now = new Date() }: { now?: Date } = {}): Promise<void> {
  const due = await takeDueSchoolWork({ kind: "forgetChild", limit: BATCH, now });

  for (const { rowId, schoolId } of due) {
    // oxlint-disable-next-line no-await-in-loop -- Each is many small transactions of its own.
    await forgetChild({ personId: rowId, schoolId });
  }
}

/**
 * Asked, written down and done in one go. What dies halfway is still owed: the night's sweep ends it, and
 * `isGone` says so.
 */
export async function forgetChildNow(
  sent: z.input<typeof forgetChildRecords.input>,
): Promise<SchoolAnswer<{ isGone: boolean }>> {
  const answer = await changeSchool(forgetChildRecords, sent);

  if (answer.status !== "ready") {
    return answer;
  }

  const { error } = await safeAsync(() =>
    forgetChild({ personId: sent.personId, schoolId: answer.data.schoolId }),
  );

  if (error) {
    reportFailure("A student's records weren't deleted at once", { error, key: sent.personId });
  }

  return { data: { isGone: !error }, status: "ready" };
}
