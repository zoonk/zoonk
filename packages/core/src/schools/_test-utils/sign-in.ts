import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { type User, prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { vi } from "vitest";
import { mockAccountSession, mockSession } from "../../_test-utils/mock-session";
import { getSession } from "../../users/get-session";
import { workInSchool } from "../access/work-in-school";
import { ensureKeys } from "../keys/live-keys";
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

/** The card of the class they were in last, as if they had just used it. */
async function openCard({
  personId,
  schoolId,
}: Pick<SchoolSessionInput, "personId" | "schoolId">): Promise<string | null> {
  const id = await workInSchool(schoolId, async ({ db, school }) => {
    const enrollment = school.keepsRecords
      ? await db.enrollment.findFirst({
          orderBy: { startsOn: "desc" },
          where: { kind: "main", personId },
        })
      : null;

    const owners = enrollment ? [{ enrollmentId: enrollment.id }] : [];
    const [key] = await ensureKeys({ db, kind: "card", now: new Date(), owners });
    return key?.id ?? null;
  });

  return id ?? null;
}

export async function addSchoolSession({
  kind = "student",
  ...who
}: SchoolSessionInput): Promise<string> {
  const token = randomUUID();
  const keyId = kind === "student" ? await openCard(who) : null;

  await prisma.schoolSession.create({
    data: { ...who, endsAt: FAR, keyId, kind, tokenDigest: digestToken(token) },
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
