import { db } from "@zoonk/db";
import "server-only";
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

  const companies = await everyCompanyDb(db).query.teamsCompanies.findMany({
    columns: { address: true, color: true, organizationId: true },
    orderBy: { createdAt: "asc" },
    where: { closedAt: { isNull: true }, emailDomain: workDomain },
  });

  const organizations = await db.query.organizations.findMany({
    columns: { id: true, logo: true, name: true },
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
    db.query.organizations.findMany({
      columns: { id: true, logo: true, name: true },
      orderBy: { name: "asc" },
      where: {
        brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } },
        members: { role: { in: ["owner", "admin"] }, userId: account.id },
      },
      with: { brandSite: { columns: { color: true } } },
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
