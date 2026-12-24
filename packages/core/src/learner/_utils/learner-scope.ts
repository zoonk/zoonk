import "server-only";
import { type Filter, and } from "@zoonk/db";
import { type LearnerSession, getLearnerSession } from "../../users/get-session";

/**
 * Who is asking and, on a company's site, the company: only its goals, and what was made in them,
 * exist there.
 */
export type LearnerScope = { organizationId?: string; userId: string };

export function toLearnerScope({ site, user }: LearnerSession): LearnerScope {
  return { ...(site && { organizationId: site.organizationId }), userId: user.id };
}

/** Null without a session. */
export async function getLearnerScope(): Promise<LearnerScope | null> {
  const session = await getLearnerSession();
  return session ? toLearnerScope(session) : null;
}

/** The goals that exist for the learner where they're asking. */
export function goalsOf({ organizationId, userId }: LearnerScope): Filter<"Goal"> {
  return (goal) =>
    organizationId === undefined
      ? goal.userId.eq(userId)
      : and(goal.organizationId.eq(organizationId), goal.userId.eq(userId));
}
