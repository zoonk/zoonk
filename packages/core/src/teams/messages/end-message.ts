import "server-only";
import { type TeamsMessage, db, eq, tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { reportFailure } from "@zoonk/utils/logger";
import { matching } from "../access/matching";
import { type SystemDb, everyCompanyDb, systemDb } from "../access/system-db";
import { lockPeople } from "../work/_utils/lock-people";
import { type TeamsMessageKind } from "./message-facts";

/** They say everything somebody has that nobody told them of. */
export const TELLS_ALL: ReadonlySet<string> = new Set<TeamsMessageKind>(["given", "invite"]);

const RETRY_MINUTES = 15;
const GIVE_UP_DAYS = 3;

/** Longer than any run sends for, so whoever had it is gone. */
const CLAIM_MINUTES = 30;

/**
 * The mail service has no key that keeps one email from leaving twice, so what a run may have sent and never said is
 * sent again this often at most.
 */
export const MOST_UNSURE = 3;

export function getNextTry(now: Date): Date {
  return new Date(now.getTime() + RETRY_MINUTES * MS_PER_MINUTE);
}

/** A claim from before this was left by a run that stopped. */
export function getLastAlive(now: Date): Date {
  return new Date(now.getTime() - CLAIM_MINUTES * MS_PER_MINUTE);
}

export async function markTold(
  client: SystemDb,
  { toldAt, workIds }: { toldAt: Date; workIds: readonly string[] },
): Promise<void> {
  await client
    .update(tables.teamsWorks)
    .set({ toldAt })
    .where(matching.teamsWorks({ id: { in: [...workIds] }, toldAt: { isNull: true } }));
}

/** Runs stopped while they sent it, over and over, so it's in an inbox by now. Call it with its person held. */
export async function settleUnsure(
  client: SystemDb,
  { claimedAt, id, kind, personId }: TeamsMessage,
): Promise<void> {
  const sentAt = claimedAt ?? new Date();

  if (TELLS_ALL.has(kind)) {
    const works = await client.query.teamsWorks.findMany({
      columns: { id: true },
      where: { createdAt: { lte: sentAt }, personId, toldAt: { isNull: true } },
    });

    await markTold(client, { toldAt: sentAt, workIds: works.map((work) => work.id) });
  }

  await client
    .update(tables.teamsMessages)
    .set({ claimedAt: null, sentAt })
    .where(eq(tables.teamsMessages.id, id));

  reportFailure("Runs kept stopping while they sent a company's message", { details: { kind } });
}

/** The mail service took it, so now they know what it says. */
export async function endMessage({
  id,
  now,
  workIds,
}: {
  id: string;
  now: Date;
  workIds: readonly string[];
}): Promise<void> {
  const message = await everyCompanyDb(db).query.teamsMessages.findFirst({ where: { id } });

  if (!message) {
    return;
  }

  const { organizationId, personId } = message;

  await db.transaction(async (tx) => {
    const client = systemDb(tx, organizationId);
    await lockPeople(tx, { organizationId, personIds: [personId] });
    await markTold(client, { toldAt: now, workIds });

    await client
      .update(tables.teamsMessages)
      .set({ claimedAt: null, sentAt: now })
      .where(eq(tables.teamsMessages.id, id));
  });
}

/** Nobody got it. It's tried again for days, counted from the first time. What it says is still untold. */
export async function returnMessage({ id, now }: { id: string; now: Date }): Promise<void> {
  const message = await everyCompanyDb(db).query.teamsMessages.findFirst({ where: { id } });

  if (!message) {
    return;
  }

  const client = systemDb(db, message.organizationId);
  const refusedAt = message.refusedAt ?? now;

  if (now.getTime() - refusedAt.getTime() > GIVE_UP_DAYS * MS_PER_DAY) {
    await client.delete(tables.teamsMessages).where(eq(tables.teamsMessages.id, id));

    reportFailure("A company's message was refused for days, so it was dropped", {
      details: { kind: message.kind },
    });

    return;
  }

  await client
    .update(tables.teamsMessages)
    .set({ claimedAt: null, notBefore: getNextTry(now), refusedAt, unsureTries: 0 })
    .where(eq(tables.teamsMessages.id, id));
}
