import "server-only";
import { prisma } from "@zoonk/db";
import { everyCompanyDb } from "../access/system-db";
import { readAccount } from "../joining/_utils/read-account";

type Look = { color: string | null; logo: string | null; name: string };

export type CompanyStart = {
  opened: (Look & { address: string })[];
  pages: (Look & { id: string })[];
  personName: string;
  workDomain: string | null;
};

async function findOpened(workDomain: string | null): Promise<CompanyStart["opened"]> {
  if (!workDomain) {
    return [];
  }

  const companies = await everyCompanyDb(prisma).teamsCompany.findMany({
    orderBy: { createdAt: "asc" },
    select: { address: true, color: true, organizationId: true },
    where: { closedAt: null, emailDomain: workDomain },
  });

  const organizations = await prisma.organization.findMany({
    select: { id: true, logo: true, name: true },
    where: { id: { in: companies.map(({ organizationId }) => organizationId) } },
  });

  return companies.flatMap(({ address, color, organizationId }) => {
    const organization = organizations.find(({ id }) => id === organizationId);

    return organization
      ? [{ address, color, logo: organization.logo, name: organization.name }]
      : [];
  });
}

export async function getCompanyStart(): Promise<CompanyStart | null> {
  const account = await readAccount();

  if (!account) {
    return null;
  }

  const [opened, pages] = await Promise.all([
    findOpened(account.workDomain),
    prisma.organization.findMany({
      orderBy: { name: "asc" },
      select: { brandSite: { select: { color: true } }, id: true, logo: true, name: true },
      where: {
        brandSite: { claimedAt: { not: null }, removedAt: null },
        members: { some: { role: { in: ["owner", "admin"] }, userId: account.id } },
      },
    }),
  ]);

  return {
    opened,
    pages: pages.map(({ brandSite, id, logo, name }) => ({
      color: brandSite?.color ?? null,
      id,
      logo,
      name,
    })),
    personName: account.name,
    workDomain: account.workDomain,
  };
}
