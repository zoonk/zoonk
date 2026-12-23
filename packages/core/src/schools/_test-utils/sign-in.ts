import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { type User, prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { vi } from "vitest";
import { mockAccountSession, mockSession } from "../../_test-utils/mock-session";
import { getSession } from "../../users/get-session";
import { SCHOOL_SESSION_HEADER, digestToken } from "../sessions/school-session-token";

const FAR = new Date("2099-01-01");

export type Account = Pick<User, "email" | "id" | "name">;

export async function addSession(account: Account): Promise<string> {
  const session = await prisma.session.create({
    data: { expiresAt: FAR, token: randomUUID(), userId: account.id },
  });

  return session.id;
}

export type SchoolSessionInput = {
  deliveryId?: string;
  kind?: "family" | "student";
  personId: string;
  schoolId: string;
};

export async function addSchoolSession({
  kind = "student",
  ...who
}: SchoolSessionInput): Promise<string> {
  const token = randomUUID();

  await prisma.schoolSession.create({
    data: { ...who, endsAt: FAR, kind, tokenDigest: digestToken(token) },
  });

  return token;
}

/** Signs in as an account whose session row is really there, since schools read it fresh. */
export async function signInToSchool(account: Account): Promise<string> {
  const sessionId = await addSession(account);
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
