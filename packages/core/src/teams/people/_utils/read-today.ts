import { foundRow } from "@zoonk/db";
import "server-only";
import { type Reads } from "../../access/open-door";
import { getCompanyDay } from "../../required/_utils/today";

export async function readToday(
  db: Reads<"teamsCompanies">,
  now: Date,
): Promise<{ timeZone: string; today: Date }> {
  const { timeZone } = foundRow(
    await db.query.teamsCompanies.findFirst({ columns: { timeZone: true } }),
  );

  return { timeZone, today: getCompanyDay({ timeZone }, now) };
}
