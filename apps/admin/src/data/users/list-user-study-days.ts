import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";

const RECENT_DAYS = 14;

/** Enough activities to fill the days listed, however much a learner does on each. */
const RECENT_BLOCKS = 400;

/** What a learner finished, by the local day they finished it on and its goal, newest first. */
export const listUserStudyDays = cacheAdminData(async (userId: string) => {
  const blocks = await prisma.studySessionBlock.findMany({
    include: {
      session: { include: { goal: true }, omit: { endSnapshot: true, startSnapshot: true } },
    },
    orderBy: { completedAt: "desc" },
    take: RECENT_BLOCKS,
    where: { completedAt: { not: null }, session: { userId }, status: "completed" },
  });

  const days = Map.groupBy(blocks, ({ finishedOn, session }) => {
    const day = finishedOn ?? session.localDate;
    return `${day.toISOString()}:${session.goalId}`;
  });

  return [...days]
    .slice(0, RECENT_DAYS)
    .flatMap(([id, [last, ...earlier]]) =>
      last
        ? [
            {
              brainPower: [last, ...earlier].reduce((total, block) => total + block.brainPower, 0),
              date: last.finishedOn ?? last.session.localDate,
              finished: [last, ...earlier].toReversed().map((block) => block.kind),
              goal: last.session.goal,
              id,
            },
          ]
        : [],
    );
});

export type UserStudyDay = Awaited<ReturnType<typeof listUserStudyDays>>[number];
