import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { after } from "next/server";
import { askApi } from "../../follow-ups/ask-api";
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
    await db.$queryRaw`SELECT id FROM concerns WHERE id = ${rowId}::uuid FOR UPDATE`;
    const concern = await db.concern.findUnique({ where: { id: rowId } });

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

    await db.concern.update({
      data: {
        told: toJson([
          ...earlier,
          ...tell.map((personId) => ({ at: now, personId, step: "told" as const })),
        ]),
      },
      where: { id: rowId },
    });

    await delaySchoolWork(db, { dueAt: nextAt, kind: KIND, rowId });
    return tell;
  });

  return (told ?? []).map((personId) => ({ personId, schoolId }));
}

/**
 * Starts telling right after the student pressed. If our API can't be reached, its own check within a minute
 * finds the ask, and the page of whoever answers shows it either way.
 */
export function startTellingHelpers(): void {
  after(async () => {
    const { error } = await safeAsync(() => askApi({ input: {}, path: "school-asks" }));

    if (error) {
      reportFailure("A student asked for a person and telling them waits for the next check", {
        error,
      });
    }
  });
}
