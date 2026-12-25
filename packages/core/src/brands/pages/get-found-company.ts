import "server-only";
import { asc, db, foundRow } from "@zoonk/db";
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

  return db.query.organizations
    .findFirst({
      columns: { description: true, name: true },
      where: { id: organizationId },
      with: {
        products: {
          columns: { id: true, name: true },
          orderBy: (row) => [asc(row.createdAt), asc(row.id)],
          where: { archivedAt: { isNull: true } },
        },
      },
    })
    .then(foundRow);
}

export type FoundCompany = Awaited<ReturnType<typeof getFoundCompany>>;
