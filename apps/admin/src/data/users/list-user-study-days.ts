import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db } from "@zoonk/db";

const RECENT_DAYS = 14;

/** Enough activities to fill the days listed, however much a learner does on each. */
const RECENT_BLOCKS = 400;

/** What a learner finished, by the local day they finished it on and its goal, newest first. */
export async function listUserStudyDays(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const blocks = await db.query.studySessionBlocks.findMany({
    limit: RECENT_BLOCKS,
    orderBy: { completedAt: "desc" },
    where: { finishedOn: { isNotNull: true }, session: { userId }, status: "completed" },
    with: { session: { with: { goal: true } } },
  });

  const days = Map.groupBy(
    blocks,
    ({ finishedOn, session }) => `${finishedOn?.toISOString()}:${session.goalId}`,
  );

  return [...days]
    .slice(0, RECENT_DAYS)
    .flatMap(([id, [last, ...earlier]]) =>
      last?.finishedOn
        ? [
            {
              brainPower: [last, ...earlier].reduce((total, block) => total + block.brainPower, 0),
              date: last.finishedOn,
              finished: [last, ...earlier].toReversed().map((block) => block.kind),
              goal: last.session.goal,
              id,
            },
          ]
        : [],
    );
}

export type UserStudyDay = Awaited<ReturnType<typeof listUserStudyDays>>[number];
