import "server-only";
import { db } from "@zoonk/db";
import { hasLivePlan } from "../../../teams/has-live-plan";
import { isAlone } from "../../../teams/is-alone";
import { findSubscribedBrands } from "../../sites/subscription";

async function mayTeamRead(organizationId: string): Promise<boolean> {
  return (await hasLivePlan(organizationId)) || (await isAlone(db, organizationId));
}

export async function isReadingCompany(organizationId: string): Promise<boolean> {
  const reading = await findReadingCompanies([organizationId]);
  return reading.has(organizationId);
}

/**
 * Which of these companies have their documents read now: one with a public page that pays for it, and one that
 * trains its people that pays, or is still somebody alone with the course they try it with.
 */
export async function findReadingCompanies(
  organizationIds: readonly string[],
): Promise<Set<string>> {
  const companies = await db.query.organizations.findMany({
    columns: { id: true, kind: true },
    where: { id: { in: [...organizationIds] } },
    with: { brandSite: { columns: { removedAt: true } } },
  });

  const teams = companies.filter(({ kind }) => kind === "teams");

  const pages = companies.filter(
    ({ brandSite, kind }) => kind !== "teams" && brandSite?.removedAt === null,
  );

  const [paying, reading] = await Promise.all([
    findSubscribedBrands(pages.map(({ id }) => id)),
    Promise.all(teams.map(async ({ id }) => ((await mayTeamRead(id)) ? [id] : []))),
  ]);

  return new Set([...paying, ...reading.flat()]);
}
