import "server-only";
import { type TeamsReads } from "../../access/door-table";
import { getCompanyDay } from "../../required/_utils/today";

/** The day it is where the company is: the one its people come and go on, and its counts are of. */
export async function readToday(
  db: { teamsCompany: Pick<TeamsReads<"TeamsCompany">, "findFirstOrThrow"> },
  now: Date,
): Promise<{ timeZone: string; today: Date }> {
  const { timeZone } = await db.teamsCompany.findFirstOrThrow({ select: { timeZone: true } });
  return { timeZone, today: getCompanyDay({ timeZone }, now) };
}
