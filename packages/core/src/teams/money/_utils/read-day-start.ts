import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { listTeamsBillSettings } from "./teams-bill-settings";

/** When today began where the company is: what somebody used up today is back tomorrow, as its pages say. */
export async function readDayStart(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<Date> {
  const [company] = await listTeamsBillSettings(tx, [organizationId]);
  const timeZone = company?.timeZone ?? "UTC";

  return getStartOfLocalDay({ localDate: getDateInTimeZone({ date: now, timeZone }), timeZone });
}
