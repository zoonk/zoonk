import "server-only";
import {
  type Filter,
  type Milestone,
  type TransactionClient,
  and,
  countRows,
  likePattern,
  or,
  prisma,
} from "@zoonk/db";
import { CHALLENGE_WIN_PREFIX, getTrapHunterBadge } from "../milestone-rules";

const challengeWinFilter: Filter<"Milestone"> = (win) =>
  and(win.key.like(likePattern.startsWith(CHALLENGE_WIN_PREFIX)), win.kind.eq("badge"));

export function findChallengeWin(
  { planItemId, userId }: { planItemId: string; userId: string },
  db: TransactionClient = prisma,
) {
  const { key } = getTrapHunterBadge(planItemId);
  return db.orm.public.Milestone.where({ key, kind: "badge", userId }).first();
}

export function countChallengeWins(
  userId: string,
  tx: TransactionClient = prisma,
  through?: Pick<Milestone, "earnedAt" | "id">,
): Promise<number> {
  return countRows(
    tx.orm.public.Milestone.where(challengeWinFilter)
      .where({ userId })
      .with(
        (query) =>
          through &&
          query.where((win) =>
            or(
              win.earnedAt.lt(through.earnedAt),
              and(win.earnedAt.eq(through.earnedAt), win.id.lte(through.id)),
            ),
          ),
      ),
  );
}

/** Wins earned before `before`, such as by a week's end, so a past week shows the tier it had. */
export function countChallengeWinsBefore(userId: string, before: Date): Promise<number> {
  return countRows(
    prisma.orm.public.Milestone.where(challengeWinFilter).where((row) =>
      and(row.earnedAt.lt(before), row.userId.eq(userId)),
    ),
  );
}
