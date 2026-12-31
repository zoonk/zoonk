import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { vi } from "vitest";
import { getSession } from "../../users/get-session";
import { anEmail } from "./an-email";

type Signed = { sessionId: string; userId: string };

const signed = new AsyncLocalStorage<Signed | null>();

async function signedInOn<T>(device: Signed | null, run: () => Promise<T>): Promise<T> {
  vi.mocked(headers).mockImplementation(async () => new Headers());

  vi.mocked(getSession).mockImplementation(async () => {
    const who = signed.getStore();

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Companies read the two ids and nothing else.
    return (who && { session: { id: who.sessionId }, user: { id: who.userId } }) as Awaited<
      ReturnType<typeof getSession>
    >;
  });

  return signed.run(device, run);
}

/** One device of theirs, which stays logged in the way it was. */
export async function openDevice(userId: string, signedInWith: string | null = null) {
  const { id: sessionId } = foundRow(
    await db
      .insert(tables.sessions)
      .values({ expiresAt: new Date("2099-01-01"), signedInWith, token: randomUUID(), userId })
      .returning(),
  );

  return <T>(run: () => Promise<T>) => signedInOn({ sessionId, userId }, run);
}

/** Their session row is there, since companies read it fresh. */
export async function signedInAs<T>(userId: string | null, run: () => Promise<T>): Promise<T> {
  return userId ? (await openDevice(userId))(run) : signedInOn(null, run);
}

/** Whoever logs in has proved their email, however they do it. */
export async function provenUser({
  email = anEmail(),
  name = "",
}: { email?: string; name?: string } = {}) {
  const { id } = await userFixture({ email, name });

  return db
    .update(tables.users)
    .set({ emailVerified: true })
    .where(eq(tables.users.id, id))
    .returning()
    .then(foundRow);
}
