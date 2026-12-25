import "server-only";
import { type Filter, type TransactionClient, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getCompanyCaller } from "../../companies/company-caller";
import { findRunAhead } from "../../companies/money/contract-runs";
import { readContractRuns } from "../../companies/money/find-live-plan";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { findCompanyId } from "../access/find-company";
import { getTeamsTag } from "../access/run-teams-capability";
import { systemDb } from "../access/system-db";
import { findTeamsActor, holdsNeed } from "../access/teams-actor";
import { NOT_FOUND, type TeamsAnswer } from "../access/teams-answer";
import { changeLogo, getPublicFolder } from "../company/change-logo";
import { findOpeners, toOpenedMark } from "../money/_utils/opened-by";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";
import { lockCompany } from "../people/_utils/lock-company";
import { listCompanyFolders } from "../proof/proof-files";

const TIMEOUT_MS = 120_000;

/** An open month counts days this would delete, and a contract is our team's to end. */
async function owesBill(tx: TransactionClient, organizationId: string): Promise<boolean> {
  const [months, contracts] = await Promise.all([
    tx.$count(
      tables.brandPeriods,
      matching.brandPeriods({ closedAt: { isNull: true }, organizationId }),
    ),
    readContractRuns(tx, { organizationId, planName: TEAMS_PLAN.name }),
  ]);

  return months > 0 || findRunAhead(contracts, new Date()) !== null;
}

/**
 * The organization stays, empty, because its bills are records we have to keep. Everything else that names it goes:
 * a test reads the database's own list, and fails on a table that isn't here.
 */
async function deleteRows(tx: TransactionClient, organizationId: string): Promise<void> {
  const where = { organizationId } satisfies Filter<"courses">;
  const client = systemDb(tx, organizationId);

  // One that never paid still counts toward what whoever opened it may use, or deleting would start that over.
  const { aiCeilingEndedAt } = foundRow(await client.query.teamsCompanies.findFirst());
  const openers = aiCeilingEndedAt ? null : await findOpeners(tx, [organizationId]);
  const openedById = openers?.get(organizationId);

  await client.delete(tables.teamsOwnParts);
  await client.delete(tables.teamsSavedLessons);
  await client.delete(tables.practiceRuns);
  // Its proof and its history can only go with the whole company, so it goes in one statement.
  await client.delete(tables.teamsCompanies);

  await tx.delete(tables.courses).where(matching.courses(where));
  await tx.delete(tables.chapters).where(matching.chapters(where));
  await tx.delete(tables.lessons).where(matching.lessons(where));
  await tx.delete(tables.items).where(matching.items(where));
  await tx.delete(tables.skills).where(matching.skills(where));
  await tx.delete(tables.brandDocuments).where(matching.brandDocuments(where));
  await tx.delete(tables.sources).where(matching.sources(where));
  await tx.delete(tables.mediaAssets).where(matching.mediaAssets(where));
  await tx.delete(tables.sentences).where(matching.sentences(where));
  await tx.delete(tables.words).where(matching.words(where));
  await tx.delete(tables.products).where(matching.products(where));
  await tx.delete(tables.members).where(matching.members(where));
  await tx.delete(tables.invitations).where(matching.invitations(where));

  foundRow(
    await tx
      .update(tables.organizations)
      .set({
        description: null,
        domain: null,
        logo: null,
        metadata: openedById ? toOpenedMark(openedById) : null,
        website: null,
      })
      .where(eq(tables.organizations.id, organizationId))
      .returning({ id: tables.organizations.id }),
  );
}

async function listFiles(tx: TransactionClient, organizationId: string): Promise<string[]> {
  const [media, sources] = await Promise.all([
    tx.query.mediaAssets.findMany({ columns: { url: true }, where: { organizationId } }),
    tx.query.sources.findMany({ columns: { blobUrl: true }, where: { organizationId } }),
  ]);

  return [...media.map(({ url }) => url), ...sources.flatMap(({ blobUrl }) => blobUrl ?? [])];
}

/** Many at once would be one long row. */
const FILES_EACH = 500;

/** In the write that deletes its rows, so they go once those are gone, and again until they are. */
async function oweFiles(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<void> {
  const [files, logos] = await Promise.all([
    listFiles(tx, organizationId),
    // Each logo they ever sent is stored still, and its history goes with the rows.
    systemDb(tx, organizationId).$count(
      tables.teamsHistories,
      eq(tables.teamsHistories.what, changeLogo.name),
    ),
  ]);

  const folders = {
    files: [],
    folders: listCompanyFolders(organizationId),
    publicFolders: logos > 0 ? [getPublicFolder(organizationId)] : [],
  };

  const alone = chunk(files, FILES_EACH).map((some) => ({
    files: some,
    folders: [],
    publicFolders: [],
  }));

  await oweFollowUps({
    db: tx,
    followUps: [folders, ...alone].map((input) => ({ input, kind: "removeFiles" as const })),
    userId,
  });
}

export async function deleteCompany({
  company,
  name,
}: {
  company: string;
  name: string;
}): Promise<TeamsAnswer<object>> {
  const organizationId = await findCompanyId(db, company);

  if (!organizationId) {
    return NOT_FOUND;
  }

  const caller = await getCompanyCaller({ organizationId });

  if ("status" in caller) {
    return caller;
  }

  const answer = await db.transaction(
    async (tx): Promise<TeamsAnswer<object>> => {
      await lockCompany(tx, organizationId);
      await lockBill(tx, organizationId);
      const actor = await findTeamsActor(tx, caller);

      if (!actor) {
        return NOT_FOUND;
      }

      if (!holdsNeed(actor, "owns")) {
        return { status: "forbidden" };
      }

      const [organization, { closedAt }] = await Promise.all([
        tx.query.organizations.findFirst({ where: { id: organizationId } }).then(foundRow),
        systemDb(tx, organizationId).query.teamsCompanies.findFirst().then(foundRow),
      ]);

      if (!closedAt) {
        return { reason: "open", status: "refused" };
      }

      if (organization.name.trim() !== name.trim()) {
        return { reason: "name", status: "refused" };
      }

      if (await owesBill(tx, organizationId)) {
        return { reason: "bill", status: "refused" };
      }

      await oweFiles(tx, { organizationId, userId: caller.userId });
      await deleteRows(tx, organizationId);

      return { data: {}, status: "ready" };
    },
    { timeoutMs: TIMEOUT_MS },
  );

  if (answer.status === "ready") {
    revalidateCacheTags([getTeamsTag(organizationId)]);
  }

  return answer;
}
