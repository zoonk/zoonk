import { db } from "@zoonk/db";
import "server-only";
import { systemDb } from "../access/system-db";

export async function findTeamsLanguage(organizationId: string): Promise<string | null> {
  const company = await systemDb(db, organizationId).query.teamsCompanies.findFirst({
    columns: { languages: true },
  });

  return company?.languages[0] ?? null;
}
