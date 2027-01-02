import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import {
  type TakenWork,
  delaySchoolWork,
  finishSchoolWork,
  hasDueSchoolWork,
  takeDueSchoolWork,
} from "../due/school-due";
import { toJson } from "../work/to-json";
import { listHelpers } from "./helpers";
import { planTelling, readTold } from "./plan-telling";

const MOST_AT_ONCE = 50;
const KIND = "tellHelpers";

export type HelperToTell = { personId: string; schoolId: string };

export function hasHelpersToTell(now: Date): Promise<boolean> {
  return hasDueSchoolWork({ kind: KIND, now });
}

export function takeHelpersToTell(now: Date): Promise<TakenWork[]> {
  return takeDueSchoolWork({ kind: KIND, limit: MOST_AT_ONCE, now });
}

/**
 * Writes down who hears now, before anything is sent, and when to look again. It answers with ids alone: a
 * run's log keeps what its steps say.
 */
export async function planHelpersToTell({
  now,
  work: { rowId, schoolId },
}: {
  now: Date;
  work: Pick<TakenWork, "rowId" | "schoolId">;
}): Promise<HelperToTell[]> {
  const told = await workInSchool(schoolId, async ({ db, school }) => {
    await db.execute(sql`SELECT id FROM concerns WHERE id = ${rowId}::uuid FOR UPDATE`);
    const concern = await db.query.concerns.findFirst({ where: { id: rowId } });

    if (!concern || concern.closedAt) {
      await finishSchoolWork(db, { kind: KIND, rowId });
      return [];
    }

    const helpers = await listHelpers({ db, now, school });
    const earlier = readTold(concern.told);

    const { nextAt, tell } = planTelling({
      askedAt: concern.createdAt,
      helperIds: helpers.map(({ personId }) => personId),
      minutes: school.settings.helperMinutes,
      now,
      told: earlier,
    });

    foundRow(
      await db
        .update(tables.concerns)
        .set({
          told: toJson([
            ...earlier,
            ...tell.map((personId) => ({ at: now, personId, step: "told" as const })),
          ]),
        })
        .where(eq(tables.concerns.id, rowId))
        .returning({ id: tables.concerns.id }),
    );

    await delaySchoolWork(db, { dueAt: nextAt, kind: KIND, rowId });
    return tell;
  });

  return (told ?? []).map((personId) => ({ personId, schoolId }));
}
