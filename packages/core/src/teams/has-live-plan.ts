import "server-only";
import { db, type TransactionClient } from "@zoonk/db";
import { findLivePlan } from "../companies/money/find-live-plan";
import { listTeamsBillSettings } from "./money/_utils/teams-bill-settings";
import { TEAMS_PLAN } from "./money/_utils/teams-plan";

/**
 * By card, with a week for a card that failed, or by a contract our team hasn't ended. Without one, or once
 * the company closed, what's started can be finished and everything can be read, and nothing new is given,
 * written or practiced.
 */
export async function hasLivePlan(
  organizationId: string,
  { db: client = db, now = new Date() }: { db?: TransactionClient; now?: Date } = {},
): Promise<boolean> {
  const [plan, [company]] = await Promise.all([
    findLivePlan(client, { now, organizationId, planName: TEAMS_PLAN.name }),
    listTeamsBillSettings(client, [organizationId]),
  ]);

  return plan !== null && company !== undefined && company.closedAt === null;
}
