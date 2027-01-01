import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { matching, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { type SchoolsDb } from "../access/in-schools";
import { ROWS_A_WRITE } from "../due/rows-a-write";
import {
  MOST_EMAILS,
  dropSharedEmails,
  isChildsEmail,
  listMayHaveEmail,
  listSharedEmails,
  listStaffAddresses,
} from "../people/student-emails";
import { type Ids, type Saving, pickMade } from "./saving";

/**
 * What each student logs in with. One who has an email keeps it, and one that's another student's is left out, as is
 * whatever typing it on the student's page would refuse.
 */
export async function saveEmails({
  ids,
  saving: { db, list, now, school },
}: {
  ids: Ids;
  saving: Saving;
}): Promise<string[]> {
  const listed = list.students
    .filter(({ emails }) => emails.length > 0)
    .map(({ emails, id }) => ({ emails, personId: ids.get(id) ?? id }));

  const may = await listMayHaveEmail({
    db,
    now,
    personIds: listed.map(({ personId }) => personId),
    school,
  });

  const taken = await listStaffAddresses({
    addresses: listed.flatMap(({ emails }) => emails),
    db,
    school,
  });

  const said = listed
    .filter(({ personId }) => may.has(personId))
    .flatMap(({ emails, personId }) =>
      emails
        .filter((address) => !taken.has(address))
        .slice(0, MOST_EMAILS)
        .map((address) => ({ address, personId })),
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
 * Once everything of a list is in, no address is a student's own and one of their adults' too. What was there before
 * stays, and of what this list brought the family's does. Answers with the contacts it still made.
 */
export async function settleSharedEmails(
  db: SchoolsDb,
  {
    childIds,
    contactIds,
    emailIds,
  }: {
    childIds: readonly string[];
    contactIds: readonly string[];
    /** What this list made students log in with. */
    emailIds: readonly string[];
  },
): Promise<string[]> {
  const ids = { in: [...childIds] };

  const made = await db.query.contacts.findMany({
    columns: { address: true, id: true, personId: true },
    where: { channel: "email", id: { in: [...contactIds] } },
  });

  // An adult's other children count too, whether or not this list has them.
  const emails = await db.query.studentEmails.findMany({
    columns: { address: true, id: true, personId: true },
    where: {
      OR: [
        { address: { in: made.map(({ address }) => address) } },
        { person: { OR: [{ id: ids }, { mergedIntoId: ids }, { merged: { id: ids } }] } },
      ],
    },
  });

  const shared: typeof emails = [];

  const used = await db.query.contacts.findMany({
    columns: { address: true },
    where: { address: { in: emails.map(({ address }) => address) }, person: { children: true } },
  });

  const addresses = new Set(used.map(({ address }) => address));

  // Only addresses that are in both, which are seldom any.
  for (const email of emails.filter(({ address }) => addresses.has(address))) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const own = await listSharedEmails(db, email.personId);
    shared.push(...(own.some(({ id }) => id === email.id) ? [email] : []));
  }

  const isNew = new Set(emailIds);
  const gone = shared.filter(({ id }) => isNew.has(id)).map(({ id }) => id);
  await db.delete(tables.studentEmails).where(matching.studentEmails({ id: { in: gone } }));

  const kept: string[] = [];

  const students = new Set(emails.map(({ address }) => address));

  for (const { address, id, personId: adultId } of made) {
    // oxlint-disable-next-line no-await-in-loop -- The same connection.
    if (students.has(address) && (await isChildsEmail(db, { address, adultId }))) {
      // oxlint-disable-next-line no-await-in-loop -- The same connection.
      await db.delete(tables.contacts).where(matching.contacts({ id }));
    } else {
      kept.push(id);
    }
  }

  // An adult the school had, whom this list gave a child.
  for (const { personId } of shared) {
    // oxlint-disable-next-line no-await-in-loop -- The same connection.
    await dropSharedEmails(db, personId);
  }

  const phones = new Set(made.map(({ id }) => id));
  return [...contactIds.filter((id) => !phones.has(id)), ...kept];
}
