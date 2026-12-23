import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getUserSessionCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";

/** A company somebody works at, and what they are there. */
export type MyCompany = {
  /** What its pages carry: `/c/<address>`. */
  address: string;
  /** `#rrggbb`. */
  color: string | null;
  /** They lead at least one team. */
  leads: boolean;
  logo: string | null;
  name: string;
  /** The name they go by there. */
  personName: string;
  role: "learns" | "owns" | "runs" | "writes";
};

export type MyCompanies = {
  account: { email: string; image: string | null; name: string };
  /** By name. A company they left, or that hasn't said yes to them, isn't here. */
  companies: MyCompany[];
};

/** Null for whoever isn't signed in, a guest included. It decides what a menu shows; each page asks for itself. */
export async function getMyCompanies(): Promise<MyCompanies | null> {
  "use cache: private";

  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return null;
  }

  const { email, id: userId, image, name } = session.user;
  cacheTag(getUserSessionCacheTag(userId));

  const people = await prisma.teamsPerson.findMany({
    include: {
      company: { select: { address: true, color: true } },
      groups: { select: { groupId: true }, take: 1, where: { leads: true } },
    },
    where: { approvedAt: { not: null }, leftOn: null, stays: { some: { toDay: null } }, userId },
  });

  const looks = await prisma.organization.findMany({
    select: { id: true, logo: true, name: true },
    where: { id: { in: people.map(({ organizationId }) => organizationId) } },
  });

  const lookOf = new Map(looks.map((look) => [look.id, look]));

  const companies = people.flatMap(
    ({ company, groups, name: personName, organizationId, role }) => {
      const look = lookOf.get(organizationId);

      return look
        ? [
            {
              address: company.address,
              color: company.color,
              leads: groups.length > 0,
              logo: look.logo,
              name: look.name,
              personName,
              role,
            },
          ]
        : [];
    },
  );

  return {
    account: { email, image: image ?? null, name },
    companies: companies.toSorted((a, b) => a.name.localeCompare(b.name)),
  };
}
