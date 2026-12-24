import "server-only";
import { prisma } from "@zoonk/db";
import { IS_PRIVATE } from "./private-site";

/**
 * Of these companies, the ones whose content only their team reads: not live yet, or put away when
 * their page changed hands. Read fresh, since going live has to open it to everyone at once.
 */
export async function listPrivateCompanies(
  organizationIds: readonly string[],
): Promise<Set<string>> {
  if (organizationIds.length === 0) {
    return new Set();
  }

  const companies = await prisma.organization.findMany({
    select: { id: true },
    where: {
      OR: [{ kind: "hidden" }, { brandSite: IS_PRIVATE }],
      id: { in: [...organizationIds] },
    },
  });

  return new Set(companies.map(({ id }) => id));
}
