import "server-only";
import { type TransactionClient } from "@zoonk/db";

/** A course only a company's team may study. */
export const TEAM_COURSE = { userId: null, visibility: "private" } as const;

/**
 * Takes a company's private plans from whoever isn't on its team anymore: their titles alone would
 * tell what the team learns. What the person learned stays theirs. Call it once the membership is
 * gone, in the same transaction.
 */
export async function endTeamStudy(
  tx: TransactionClient,
  { organizationId }: { organizationId: string },
): Promise<void> {
  await tx.goal.deleteMany({
    where: {
      organizationId,
      primaryCourse: TEAM_COURSE,
      user: { members: { none: { organizationId } } },
    },
  });
}
