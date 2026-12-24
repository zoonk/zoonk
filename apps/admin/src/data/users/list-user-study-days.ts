import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { and, prisma, related } from "@zoonk/db";

const RECENT_DAYS = 14;

/** Enough activities to fill the days listed, however much a learner does on each. */
const RECENT_BLOCKS = 400;

/** What a learner finished, by the local day they finished it on and its goal, newest first. */
export async function listUserStudyDays(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await prisma.orm.public.StudySessionBlock.where((row) =>
    and(row.finishedOn.isNotNull(), row.session.some({ userId }), row.status.eq("completed")),
  )
    .orderBy((row) => row.completedAt.desc())
    .limit(RECENT_BLOCKS)
    .include("session", (session) => session.include("goal"))
    .all();

  const blocks = rows.map((block) => {
    const session = related(block.session);
    return { ...block, session: { ...session, goal: related(session.goal) } };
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
