import "server-only";
import { type Filter, matching, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

/**
 * The address we were given last is the only one their school keeps, or none for a printed code. Says whether
 * it changed: a code is only for whom it went to, so another address, or paper, gets another.
 */
export async function keepEmail({
  db: client,
  email,
  personId,
}: {
  db: SchoolsDb;
  email: string | null;
  personId: string;
}): Promise<boolean> {
  const own = { channel: "email", personId } satisfies Filter<"contacts">;

  const live = await client.query.contacts.findMany({
    columns: { address: true },
    where: { ...own, stoppedAt: { isNull: true } },
  });

  if (live.length <= 1 && (live[0]?.address ?? null) === email) {
    return false;
  }

  await client
    .update(tables.contacts)
    .set({ stoppedAt: new Date() })
    .where(matching.contacts({ ...own, stoppedAt: { isNull: true } }));

  if (email) {
    await client
      .insert(tables.contacts)
      .values({ ...own, address: email })
      .onConflictDoNothing();

    // One they had before comes back.
    await client
      .update(tables.contacts)
      .set({ stoppedAt: null })
      .where(matching.contacts({ ...own, address: email }));
  }

  return true;
}
