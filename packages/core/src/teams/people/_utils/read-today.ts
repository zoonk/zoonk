import { foundRow } from "@zoonk/db";
import "server-only";
import { type TeamsReads } from "../../access/door-table";
import { getCompanyDay } from "../../required/_utils/today";

export async function readToday(
  db: { teamsCompany: Pick<TeamsReads<"TeamsCompany">, "findFirstOrThrow"> },
  now: Date,
): Promise<{ timeZone: string; today: Date }> {
  const { timeZone } = foundRow(
    await db.query.teamsCompanies.findFirst({ columns: { timeZone: true } }),
  );
  return { timeZone, today: getCompanyDay({ timeZone }, now) };
}
