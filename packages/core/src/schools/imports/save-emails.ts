import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { matching, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { type SchoolsDb } from "../access/in-schools";
import { ROWS_A_WRITE } from "../due/rows-a-write";
import { type Ids, type Saving, pickMade } from "./saving";

/**
 * What each student logs in with. One who has an email keeps it, and one that's another student's, or an adult's of
 * theirs, is left out: whoever knows whose it is writes it on their page.
 */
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

  const addresses = said.map(({ address }) => address);
  const personIds = said.map(({ personId }) => personId);

  const [have, families] = [
    await db.query.studentEmails.findMany({
      columns: { personId: true },
      where: { personId: { in: personIds } },
    }),
    await db.query.guardians.findMany({
      columns: { childId: true },
      where: { adult: { contacts: { address: { in: addresses } } }, childId: { in: personIds } },
      with: { adult: { columns: {}, with: { contacts: { columns: { address: true } } } } },
    }),
  ];

  const hasOne = new Set(have.map(({ personId }) => personId));

  const isFamilys = new Set(
    families.flatMap(({ adult, childId }) =>
      adult.contacts.map(({ address }) => `${childId} ${address}`),
    ),
  );

  const rows = said
    .filter(
      ({ address, personId }) => !hasOne.has(personId) && !isFamilys.has(`${personId} ${address}`),
    )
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

/** Takes out what this list wrote for an adult and is their child's own already. Answers with the ones that stay. */
export async function dropChildrensOwn(db: SchoolsDb, contactIds: string[]): Promise<string[]> {
  const contacts = await db.query.contacts.findMany({
    columns: { address: true, id: true },
    where: { id: { in: contactIds } },
    with: {
      person: {
        columns: {},
        with: {
          children: {
            columns: {},
            with: {
              child: { columns: {}, with: { studentEmails: { columns: { address: true } } } },
            },
          },
        },
      },
    },
  });

  const childrens = contacts.filter(({ address, person }) =>
    person.children.some(({ child }) => child.studentEmails.some((own) => own.address === address)),
  );

  const gone = new Set(childrens.map(({ id }) => id));
  await db.delete(tables.contacts).where(matching.contacts({ id: { in: [...gone] } }));
  return contactIds.filter((id) => !gone.has(id));
}
