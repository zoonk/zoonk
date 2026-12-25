import "server-only";
import { type Goal, type StudySession, type StudySessionBlock, db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerSession } from "../../users/get-session";

export type StudySessionRow = StudySession & { blocks: StudySessionBlock[]; goal: Goal | null };

type OwnedStudySession =
  | { session: StudySessionRow; status: "ready"; userId: string }
  | { status: "notFound" }
  | { status: "unauthorized" };

export const STUDY_SESSION_INCLUDE = {
  with: { blocks: { orderBy: { position: "asc" } }, goal: true },
} as const;

/** Internal: `userId` must come from a session or a learner's own write, never from a client. */
async function findStudySessionFor({
  sessionId,
  userId,
  organizationId,
}: {
  sessionId: string;
  userId: string;
  organizationId?: string;
}): Promise<Exclude<OwnedStudySession, { status: "unauthorized" }>> {
  const row = isUuid(sessionId)
    ? await db.query.studySessions.findFirst({
        ...STUDY_SESSION_INCLUDE,
        where: { id: sessionId, userId, ...(organizationId && { goal: { organizationId } }) },
      })
    : null;

  return row ? { session: row, status: "ready", userId } : { status: "notFound" };
}

/** Requires sign-in and ownership; other learners' session ids return not-found without revealing existence. */

export type OwnedStudyBlock =
  | { block: StudySessionBlock; session: StudySessionRow; status: "ready"; userId: string }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Internal: `userId` must come from a session or a learner's own write, never from a client. */
export async function findStudyBlockFor({
  blockId,
  sessionId,
  userId,
  organizationId,
}: {
  blockId: string;
  sessionId: string;
  userId: string;
  organizationId?: string;
}): Promise<Exclude<OwnedStudyBlock, { status: "unauthorized" }>> {
  const owned = await findStudySessionFor({ organizationId, sessionId, userId });

  if (owned.status !== "ready") {
    return owned;
  }

  const block = owned.session.blocks.find((candidate) => candidate.id === blockId);

  return block
    ? { block, session: owned.session, status: "ready", userId: owned.userId }
    : { status: "notFound" };
}

/** Requires sign-in and ownership of both the session and its block. */
export async function findOwnedStudyBlock({
  blockId,
  sessionId,
}: {
  blockId: string;
  sessionId: string;
}): Promise<OwnedStudyBlock> {
  const session = await getLearnerSession();

  return session
    ? findStudyBlockFor({
        blockId,
        organizationId: session.site?.organizationId,
        sessionId,
        userId: session.user.id,
      })
    : { status: "unauthorized" };
}
