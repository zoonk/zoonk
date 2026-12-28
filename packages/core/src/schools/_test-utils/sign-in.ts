import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { type User, db, foundRow, tables } from "@zoonk/db";
import { headers } from "next/headers";
import { vi } from "vitest";
import { mockAccountSession, mockSession } from "../../_test-utils/mock-session";
import { getSession } from "../../users/get-session";
import { SCHOOL_SESSION_HEADER } from "../sessions/school-session-token";
import { type SchoolSessionInput, addSchoolSession } from "./school-session";

const FAR = new Date("2099-01-01");
const DAY_MS = 24 * 60 * 60 * 1000;

export type Account = Pick<User, "email" | "id" | "name">;

async function addSession(account: Account, at: Date): Promise<string> {
  const session = foundRow(
    await db
      .insert(tables.sessions)
      .values({ createdAt: at, expiresAt: FAR, token: randomUUID(), userId: account.id })
      .returning(),
  );

  return session.id;
}

/**
 * Signs in as an account whose session row is really there, since schools read it fresh. They logged in
 * yesterday unless it says when, so what asks for the second step does.
 */
export async function signInToSchool(
  account: Account,
  at = new Date(Date.now() - DAY_MS),
): Promise<string> {
  const sessionId = await addSession(account, at);
  vi.mocked(headers).mockResolvedValue(new Headers());
  mockAccountSession({ sessionId, user: account });
  return sessionId;
}

export function signOutOfSchool(): void {
  vi.mocked(headers).mockResolvedValue(new Headers());
  mockSession(null);
}

/** Signs in a child or a family with a session of their own. */
export async function signInWithSchoolSession(who: SchoolSessionInput): Promise<string> {
  const token = await addSchoolSession(who);
  mockSession(null);
  vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: token }));
  return token;
}

export type Identity = { account: Account | null; request: Headers; sessionId: string | null };

const identities = new AsyncLocalStorage<Identity>();

/** Several people at once, each in their own `run`, where a mocked session is otherwise the whole file's. */
export function asSomeone<T>(identity: Identity, run: () => Promise<T>): Promise<T> {
  vi.mocked(headers).mockImplementation(
    async () => identities.getStore()?.request ?? new Headers(),
  );

  vi.mocked(getSession).mockImplementation(async () => {
    const { account = null, sessionId = null } = identities.getStore() ?? {};

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Schools read the ids and the guest flag.
    return (account && {
      session: { id: sessionId },
      user: { ...account, isAnonymous: false },
    }) as Awaited<ReturnType<typeof getSession>>;
  });

  return identities.run(identity, run);
}

export async function identifyAccount(account: Account): Promise<Identity> {
  const sessionId = await addSession(account, new Date());
  return { account, request: new Headers(), sessionId };
}

/** Runs as an account that just logged in, beside anybody else. */
export async function asAccount<T>(account: Account, run: () => Promise<T>): Promise<T> {
  return asSomeone(await identifyAccount(account), run);
}
