import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { vi } from "vitest";
import { getSession } from "../../users/get-session";

type Signed = { sessionId: string; userId: string };

const signed = new AsyncLocalStorage<Signed | null>();

/** Their session row is there, since companies read it fresh. */
export async function signedInAs<T>(userId: string | null, run: () => Promise<T>): Promise<T> {
  vi.mocked(headers).mockImplementation(async () => new Headers());

  vi.mocked(getSession).mockImplementation(async () => {
    const who = signed.getStore();

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Companies read the two ids and nothing else.
    return (who && { session: { id: who.sessionId }, user: { id: who.userId } }) as Awaited<
      ReturnType<typeof getSession>
    >;
  });

  const session =
    userId &&
    foundRow(
      await db
        .insert(tables.sessions)
        .values({ expiresAt: new Date("2099-01-01"), token: randomUUID(), userId })
        .returning(),
    );

  return signed.run(session ? { sessionId: session.id, userId: session.userId } : null, run);
}

export async function provenUser({ email, name = "" }: { email: string; name?: string }) {
  const { id } = await userFixture({ email, name });

  return db
    .update(tables.users)
    .set({ emailVerified: true })
    .where(eq(tables.users.id, id))
    .returning()
    .then(foundRow);
}
