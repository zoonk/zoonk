import "server-only";
import { type Goal, type StudySession, type StudySessionBlock, db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerSession } from "../../users/get-session";

export type StudySessionRow = StudySession & { blocks: StudySessionBlock[]; goal: Goal | null };

export const STUDY_SESSION_INCLUDE = {
  with: { blocks: { orderBy: { position: "asc" } }, goal: true },
} as const;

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
  const session = isUuid(sessionId)
    ? await db.query.studySessions.findFirst({
        ...STUDY_SESSION_INCLUDE,
        where: { id: sessionId, userId, ...(organizationId && { goal: { organizationId } }) },
      })
    : null;

  const block = session?.blocks.find((candidate) => candidate.id === blockId);
  return session && block ? { block, session, status: "ready", userId } : { status: "notFound" };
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
