import "server-only";
import {
  type Filter,
  type Milestone,
  type TransactionClient,
  db,
  matching,
  tables,
} from "@zoonk/db";
import { CHALLENGE_WIN_PREFIX, getTrapHunterBadge } from "../milestone-rules";

const challengeWinFilter = {
  key: { like: `${CHALLENGE_WIN_PREFIX}%` },
  kind: "badge",
} satisfies Filter<"milestones">;

export function findChallengeWin(
  { planItemId, userId }: { planItemId: string; userId: string },
  client: TransactionClient = db,
) {
  const { key } = getTrapHunterBadge(planItemId);

  return client.query.milestones
    .findFirst({ where: { key, kind: "badge", userId } })
    .then((row) => row ?? null);
}

export function countChallengeWins(
  userId: string,
  tx: TransactionClient = db,
  through?: Pick<Milestone, "earnedAt" | "id">,
): Promise<number> {
  return tx.$count(
    tables.milestones,
    matching.milestones({
      ...challengeWinFilter,
      ...(through && {
        OR: [
          { earnedAt: { lt: through.earnedAt } },
          { earnedAt: { eq: through.earnedAt }, id: { lte: through.id } },
        ],
      }),
      userId,
    }),
  );
}

/** Wins earned before `before`, such as by a week's end, so a past week shows the tier it had. */
export function countChallengeWinsBefore(userId: string, before: Date): Promise<number> {
  return db.$count(
    tables.milestones,
    matching.milestones({ ...challengeWinFilter, earnedAt: { lt: before }, userId }),
  );
}
