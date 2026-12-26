import { type TeamsCompany, asc, db } from "@zoonk/db";
import "server-only";
import { findByDomain, findCompaniesThatListed } from "../joining/_utils/find-by-domain";
import { readAccount } from "../joining/_utils/read-account";

type Look = { color: string | null; logo: string | null; name: string };

export type CompanyStart = {
  /** Whoever put their email on its list. */
  listed: (Look & { address: string })[];
  opened: (Look & { address: string })[];
  /** Whose this is, for what their browser keeps. */
  owner: string;
  pages: (Look & { id: string })[];
  personName: string;
  workDomain: string | null;
};

type Found = Pick<TeamsCompany, "address" | "color" | "organizationId">;

async function toLooks(companies: readonly Found[]): Promise<CompanyStart["opened"]> {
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

  const [listed, opened, pages] = await Promise.all([
    findCompaniesThatListed(db, account).then(toLooks),
    findByDomain(db, { workDomain: account.workDomain }).then(toLooks),
    db.query.organizations.findMany({
      columns: { id: true, logo: true, name: true },
      orderBy: (row) => [asc(row.name), asc(row.id)],
      where: {
        brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } },
        members: { role: { in: ["owner", "admin"] }, userId: account.id },
      },
      with: { brandSite: { columns: { color: true } } },
    }),
  ]);

  return {
    listed,
    opened,
    owner: account.id,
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
