import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { everyCompanyDb } from "../../access/system-db";

/** The history's name for it, which `openCompany` writes with whoever opened it. */
const OPENED = "openCompany";

/** Kept on the organization a deleted company leaves, since its history goes with it. */
export function toOpenedMark(userId: string): string {
  return JSON.stringify({ openedById: userId });
}

/**
 * The account that opened a company, whatever it does there now: handing companies over to a second account would
 * give each a ceiling of its own again. Null when our team opened it, or once that account is gone.
 */
export async function findOpener(
  db: TransactionClient,
  organizationId: string,
): Promise<string | null> {
  const opened = await everyCompanyDb(db).teamsHistory.findFirst({
    orderBy: { createdAt: "asc" },
    select: { personId: true },
    where: { by: "person", organizationId, what: OPENED },
  });

  const person =
    opened?.personId &&
    (await everyCompanyDb(db).teamsPerson.findFirst({
      select: { userId: true },
      where: { id: opened.personId, organizationId },
    }));

  return person ? person.userId : null;
}

/** Every company this account opened that never paid a bill, the ones they deleted since included. */
export async function listUnpaidOpenedBy(db: TransactionClient, userId: string): Promise<string[]> {
  const [people, deleted] = await Promise.all([
    everyCompanyDb(db).teamsPerson.findMany({
      select: { id: true, organizationId: true },
      where: { company: { aiCeilingEndedAt: null }, userId },
    }),
    db.organization.findMany({
      select: { id: true },
      where: { kind: "teams", metadata: toOpenedMark(userId) },
    }),
  ]);

  const opened = await everyCompanyDb(db).teamsHistory.findMany({
    select: { organizationId: true },
    where: {
      by: "person",
      organizationId: { in: people.map(({ organizationId }) => organizationId) },
      personId: { in: people.map(({ id }) => id) },
      what: OPENED,
    },
  });

  return [
    ...new Set([
      ...opened.map(({ organizationId }) => organizationId),
      ...deleted.map(({ id }) => id),
    ]),
  ];
}
