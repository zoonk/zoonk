import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { workInSchool } from "../access/work-in-school";
import { finishSchoolWork, oweSchoolWork, takeDueSchoolWork } from "../due/school-due";
import { listPersonIds } from "../people/person-ids";
import { logDeletion } from "./deletion-log";
import { forgetMessages } from "./forget-messages";
import { forgetAboutPeople } from "./forget-people";
import { forgetWork } from "./forget-work";
import { readHeld } from "./hold-records";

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
    const ids = await listPersonIds(db, personId);
    const here = await db.enrollment.count({ where: { endsOn: null, personId: { in: ids } } });

    if (here > 0) {
      return refuse("stillHere");
    }

    const held = await readHeld(db, now);

    if (held.everyone || ids.some((id) => held.ids.includes(id))) {
      return refuse("held");
    }

    await oweSchoolWork(db, { dueAt: now, kind: "forgetChild", rowId: personId });
    return { after: { forgotten: true }, before: null, output: { schoolId: school.id } };
  },
  target: ({ personId }) => ({ person: personId }),
});

type Child = { personId: string; schoolId: string };

/** The deletion itself. Run again after it died halfway, or on a restored backup, it ends in the same place. */
export async function forgetChild(
  { personId, schoolId }: Child,
  { isLogged = false }: { isLogged?: boolean } = {},
): Promise<void> {
  const ids = (await workInSchool(schoolId, ({ db }) => listPersonIds(db, personId))) ?? [];

  if (ids.length === 0) {
    return;
  }

  if (!isLogged) {
    await logDeletion({ personId, schoolId });
  }

  await forgetWork({ endedBefore: null, heldIds: [], personIds: ids, schoolId });
  await forgetMessages({ aboutIds: ids, before: new Date(), heldIds: [], schoolId });
  await forgetAboutPeople({ heldIds: [], ids, schoolId });

  await workInSchool(schoolId, ({ db }) =>
    finishSchoolWork(db, { kind: "forgetChild", rowId: personId }),
  );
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
