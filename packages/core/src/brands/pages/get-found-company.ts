import "server-only";
import { prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";

/**
 * What we understood of a company from its website, for its own people to check. The caller knows
 * that whoever asks may see its page.
 */
export async function getFoundCompany(organizationId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  return prisma.organization.findUniqueOrThrow({
    select: {
      description: true,
      name: true,
      products: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, name: true },
        where: { archivedAt: null },
      },
    },
    where: { id: organizationId },
  });
}

export type FoundCompany = Awaited<ReturnType<typeof getFoundCompany>>;
