import "server-only";
import { type HouseWords } from "@zoonk/ai/tasks/_utils/house-words";
import { prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";

export async function readHouseWords(
  organizationId: string | null | undefined,
): Promise<HouseWords | undefined> {
  const company = organizationId
    ? await systemDb(prisma, organizationId).teamsCompany.findFirst({
        select: { wordsItAvoids: true, wordsItUses: true },
      })
    : null;

  return company ? { avoids: company.wordsItAvoids, uses: company.wordsItUses } : undefined;
}
