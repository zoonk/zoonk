import "server-only";
import { type AiLock, runWithAiOpen } from "@zoonk/ai/ai-lock";
import { sumOf } from "@zoonk/utils/number";
import { countSchoolAi, settleSchoolAi } from "../../ai-calls/school-ai-days";
import { readSchoolFacts } from "../access/school-facts";
import { findAiPayment } from "./ai-payment";
import { hasAiLeft } from "./ai-stop";
import { stopAi } from "./stop-ai";

/** Above what an answer usually costs, and counted only while it's asked. */
const USUAL_USD = 0.01;

type Asked = {
  forecastUsd: number;
  /** Looking for a student in danger, which is never refused. */
  isSafety: boolean;
  schoolId: string;
  /** When what it's part of began: what somebody started is finished. */
  startedAt?: Date | null;
};

/** The day it's counted on. Null when it can't be made. */
async function count({
  forecastUsd,
  isSafety,
  schoolId,
  startedAt = null,
}: Asked): Promise<string | null> {
  const now = new Date();
  const school = await readSchoolFacts(schoolId);

  if (!school) {
    return null;
  }

  const { aiStop } = school;

  if (!isSafety && !hasAiLeft({ aiStop, now, startedAt })) {
    return null;
  }

  const { dayId, full } = await countSchoolAi({
    forecastUsd,
    // Before anything stopped it, whatever has begun goes on.
    goesOn: isSafety || startedAt !== null,
    now,
    organizationId: schoolId,
    payment: await findAiPayment({ now, school }),
  });

  if (full.length > 0 && !aiStop) {
    // Its own amount is a calendar month's. The one trials share may have room again by tomorrow.
    const isItsOwn = full.some(({ where }) => where.subscriptionId);
    const [year, month, day] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()];

    const until = new Date(
      isItsOwn ? Date.UTC(year, month + 1, 1) : Date.UTC(year, month, day + 1),
    );

    await stopAi({ now, school, until });
  }

  return dayId;
}

/**
 * The one way out to a model for a school, so what it costs is always counted. Null for a trial with
 * nothing left and for a plan that's over, which every caller treats like the tool being off. A plan that's paid is
 * never refused.
 */
export async function askForSchool<Result>({
  allows,
  ask,
  forecastUsd = USUAL_USD,
  isSafety = false,
  schoolId,
  startedAt,
}: Pick<Asked, "schoolId" | "startedAt"> &
  Partial<Asked> & {
    allows: Exclude<AiLock["allows"], "nothing">;
    ask: () => Promise<Result>;
  }): Promise<Result | null> {
  const dayId = await count({ forecastUsd, isSafety, schoolId, startedAt });

  if (!dayId) {
    return null;
  }

  const costs: (number | null)[] = [];

  try {
    return await runWithAiOpen({ allows, onCost: (usd) => costs.push(usd), schoolId }, ask);
  } finally {
    // One nobody could price keeps what was counted for it.
    const costUsd = sumOf(costs.map((usd) => usd ?? forecastUsd));
    await settleSchoolAi({ costUsd, dayId, forecastUsd });
  }
}
