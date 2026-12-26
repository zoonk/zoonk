import { foundRow } from "@zoonk/db";
import "server-only";
import { type Reads } from "../../access/open-door";
import { getCompanyDay } from "../../required/_utils/today";

export async function readToday(
  db: Reads<"teamsCompanies">,
  now: Date,
): Promise<{ openedOn: Date; timeZone: string; today: Date }> {
  const { createdAt, timeZone } = foundRow(
    await db.query.teamsCompanies.findFirst({ columns: { createdAt: true, timeZone: true } }),
  );

  return {
    openedOn: getCompanyDay({ timeZone }, createdAt),
    timeZone,
    today: getCompanyDay({ timeZone }, now),
  };
}
