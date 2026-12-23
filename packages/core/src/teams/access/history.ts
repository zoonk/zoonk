import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { type HistoryFields } from "./define-teams-capability";
import { systemDb } from "./system-db";
import { type TeamsActor } from "./teams-actor";

type Entry = {
  aboutId?: string | null;
  after: HistoryFields | null;
  before: HistoryFields | null;
  what: string;
};

async function readToolName(tx: TransactionClient, clientId: string): Promise<string | null> {
  const client = await tx.oauthClient.findUnique({ select: { name: true }, where: { clientId } });
  return client?.name ?? null;
}

/** Only the runner writes it, in the transaction of what it records. */
export async function writeTeamsHistory(
  tx: TransactionClient,
  { actor, entry: { aboutId, after, before, what } }: { actor: TeamsActor; entry: Entry },
): Promise<void> {
  const isTool = actor.clientId !== DASHBOARD_CLIENT;

  await systemDb(tx, actor.organizationId).teamsHistory.create({
    data: {
      aboutId,
      after: after ?? undefined,
      before: before ?? undefined,
      by: isTool ? "tool" : "person",
      personId: actor.personId,
      personName: actor.name,
      toolName: isTool ? await readToolName(tx, actor.clientId) : null,
      what,
    },
  });
}

/** What Zoonk did by itself for a company, such as a law's course that changed. */
export async function writeZoonkHistory(
  tx: TransactionClient,
  { entry, organizationId }: { entry: Entry; organizationId: string },
): Promise<void> {
  await systemDb(tx, organizationId).teamsHistory.create({
    data: {
      aboutId: entry.aboutId,
      after: entry.after ?? undefined,
      before: entry.before ?? undefined,
      by: "zoonk",
      what: entry.what,
    },
  });
}
