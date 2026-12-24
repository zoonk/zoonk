import "server-only";
import { prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";

export async function findTeamsLanguage(organizationId: string): Promise<string | null> {
  const company = await systemDb(prisma, organizationId).teamsCompany.findFirst({
    select: { languages: true },
  });

  return company?.languages[0] ?? null;
}
