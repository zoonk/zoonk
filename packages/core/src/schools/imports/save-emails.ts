import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { matching, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { type SchoolsDb } from "../access/in-schools";
import { ROWS_A_WRITE } from "../due/rows-a-write";
import { dropSharedEmails, isChildsEmail } from "../people/student-emails";
import { type Ids, type Saving, pickMade } from "./saving";

/** What each student logs in with. One who has an email keeps it, and one that's another student's is left out. */
export async function saveEmails({
  ids,
  saving: { db, keepsRecords, list },
}: {
  ids: Ids;
  saving: Saving;
}): Promise<string[]> {
  if (!keepsRecords) {
    return [];
  }

  const said = list.students.flatMap(({ emails, id }) =>
    emails.map((address) => ({ address, personId: ids.get(id) ?? id })),
  );

  const personIds = said.map(({ personId }) => personId);

  const have = await db.query.studentEmails.findMany({
    columns: { personId: true },
    where: { personId: { in: personIds } },
  });

  const hasOne = new Set(have.map(({ personId }) => personId));

  const rows = said
    .filter(({ personId }) => !hasOne.has(personId))
    .map((row) => ({ ...row, id: randomUUIDv7() }));

  for (const some of chunk(rows, ROWS_A_WRITE)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db.insert(tables.studentEmails).values(some).onConflictDoNothing();
  }

  const saved = await db.query.studentEmails.findMany({
    columns: { id: true },
    where: { personId: { in: personIds } },
  });

  return pickMade(rows, saved);
}

/**
 * Once everything of a list is in, no address is a student's own and one of their adults' too. The one that was there
 * before stays, and what this list brought goes. Answers with the contacts it still made.
 */
export async function settleSharedEmails(
  db: SchoolsDb,
  { childIds, contactIds }: { childIds: readonly string[]; contactIds: readonly string[] },
): Promise<string[]> {
  const ids = { in: [...childIds] };

  const emails = await db.query.studentEmails.findMany({
    columns: { address: true, id: true, personId: true },
    where: { person: { OR: [{ id: ids }, { mergedIntoId: ids }, { merged: { id: ids } }] } },
  });

  const contacts = await db.query.contacts.findMany({
    columns: { address: true, id: true, personId: true },
    where: {
      address: { in: emails.map(({ address }) => address) },
      person: { children: true },
      stoppedAt: { isNull: true },
    },
  });

  const made = new Set(contactIds);

  // Only addresses that are in both, which are seldom any.
  for (const { address, id, personId: adultId } of contacts) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    if (made.has(id) && (await isChildsEmail(db, { address, adultId }))) {
      // oxlint-disable-next-line no-await-in-loop -- The same connection.
      await db.delete(tables.contacts).where(matching.contacts({ id }));
      made.delete(id);
    }
  }

  const addresses = new Set(contacts.map(({ address }) => address));

  for (const { address, personId } of emails) {
    if (addresses.has(address)) {
      // oxlint-disable-next-line no-await-in-loop -- The same connection.
      await dropSharedEmails(db, personId);
    }
  }

  return [...made];
}
