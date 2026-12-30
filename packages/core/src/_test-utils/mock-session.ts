import { vi } from "vitest";
import {
  type LearnerSession,
  getLearnerSession,
  getSession,
  getSiteAccount,
} from "../users/get-session";

export function mockSession(userId: string | null): void {
  vi.mocked(getSession).mockResolvedValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Business tests only read the trusted identity field and should not duplicate Better Auth's complete session fixture.
    userId ? ({ user: { id: userId } } as Awaited<ReturnType<typeof getSession>>) : null,
  );
}

type SiteLearner = { organizationId: string; userId: string };

function siteLearner({ organizationId, userId }: SiteLearner) {
  return {
    session: { createdAt: new Date(), expiresAt: new Date("2099-01-01"), id: crypto.randomUUID() },
    site: { custom: false, hostname: "class.zoonk.app", organizationId },
    user: { email: "ana@example.test", id: userId, isAnonymous: false, name: "Ana" },
  } satisfies LearnerSession;
}

/** Signs the learner in on a company's own site. */
export function mockSiteSession(learner: SiteLearner): void {
  vi.mocked(getLearnerSession).mockResolvedValue(siteLearner(learner));
}

/** The same for what asks who is logged in there, whatever they agreed to. */
export function mockSiteAccount(learner: SiteLearner): void {
  vi.mocked(getSiteAccount).mockResolvedValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What reads the site's account needs only who and where.
    siteLearner(learner) as Awaited<ReturnType<typeof getSiteAccount>>,
  );
}

export function mockAdminSession(userId: string): void {
  vi.mocked(getSession).mockResolvedValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Admin capabilities only read the identity and role.
    { user: { id: userId, role: "admin" } } as Awaited<ReturnType<typeof getSession>>,
  );
}

export function mockGuestSession(userId: string): void {
  vi.mocked(getSession).mockResolvedValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Business tests only read the identity and guest flag.
    { user: { id: userId, isAnonymous: true } } as Awaited<ReturnType<typeof getSession>>,
  );
}

export function mockSessionFailure(error: Error): void {
  vi.mocked(getSession).mockRejectedValue(error);
}

export function mockAccountSession({
  emailVerified = true,
  expiresAt = new Date("2099-01-01T00:00:00.000Z"),
  isAnonymous = false,
  sessionId,
  signedInAt = new Date("2026-01-01T00:00:00.000Z"),
  user,
}: {
  emailVerified?: boolean;
  expiresAt?: Date;
  isAnonymous?: boolean;
  sessionId?: string;
  signedInAt?: Date;
  user: { email: string; id: string; name: string };
}): void {
  const session = {
    session: { createdAt: signedInAt, expiresAt, id: sessionId },
    user: {
      email: user.email,
      emailVerified,
      id: user.id,
      image: null,
      isAnonymous,
      name: user.name,
    },
  };

  vi.mocked(getSession).mockResolvedValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Reads that show the account need its fields and the session's times, not Better Auth's whole session.
    session as Awaited<ReturnType<typeof getSession>>,
  );
}
