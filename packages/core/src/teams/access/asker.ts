import "server-only";
import { type BrandScope } from "@zoonk/auth/brand-access-contract";
import { type TransactionClient, db, tables } from "@zoonk/db";
import { type CompanyCaller, getCompanyCaller } from "../../companies/company-caller";
import { findCompanyId } from "./find-company";
import { matching } from "./matching";
import { findTeamsActor } from "./teams-actor";

type Person = Pick<CompanyCaller, "organizationId" | "userId">;

async function findBegunIds(
  client: TransactionClient,
  { organizationId, userId }: Person,
): Promise<string[]> {
  const parts = await client
    .selectDistinct({ trainingId: tables.teamsOwnParts.trainingId })
    .from(tables.teamsOwnParts)
    .where(matching.teamsOwnParts({ organizationId, userId, workId: { isNull: true } }));

  return parts.map(({ trainingId }) => trainingId);
}

async function findEverPersonIds(
  client: TransactionClient,
  { organizationId, userId }: Person,
): Promise<string[]> {
  const rows = await client.query.teamsPeople.findMany({
    columns: { id: true },
    where: { organizationId, userId },
  });

  return rows.map(({ id }) => id);
}

/** What somebody began, and each time they were on the company's list. */
export async function findOwnPast(client: TransactionClient, person: Person) {
  const [begunIds, everPersonIds] = await Promise.all([
    findBegunIds(client, person),
    findEverPersonIds(client, person),
  ]);

  return { begunIds, everPersonIds };
}

type Request = { organizationId: string; toolScope?: BrandScope };

/** Who asks, read again for each question. */
export const FRESH_ASKER = {
  findActor: (caller: CompanyCaller) => findTeamsActor(db, caller),
  findCaller: (request: Request) => getCompanyCaller(request),
  findCompanyId: (company: string) => findCompanyId(db, company),
  findOwnPast: ({ organizationId, userId }: Person) => findOwnPast(db, { organizationId, userId }),
};

export type Asker = typeof FRESH_ASKER;

async function findPageActor(caller: CompanyCaller) {
  "use cache: private";
  return FRESH_ASKER.findActor(caller);
}

async function findPageCaller(request: Request) {
  "use cache: private";
  return FRESH_ASKER.findCaller(request);
}

async function findPageCompanyId(company: string) {
  "use cache: private";
  return FRESH_ASKER.findCompanyId(company);
}

async function findPageOwnPast({ organizationId, userId }: Person) {
  "use cache: private";
  return FRESH_ASKER.findOwnPast({ organizationId, userId });
}

/**
 * For the reads that draw one page: a request asks who it is once, not again for each of its parts.
 * Never for a change, which could follow one that took their place there away.
 */
export const PAGE_ASKER: Asker = {
  findActor: findPageActor,
  findCaller: findPageCaller,
  findCompanyId: findPageCompanyId,
  findOwnPast: findPageOwnPast,
};
