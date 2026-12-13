import "server-only";
import { type AttemptWhereInput, type StudySessionBlock, prisma } from "@zoonk/db";
import { getBlockItemIds, readBlockPayload } from "../../../sessions/block-payload";

function blockAnswers(block: StudySessionBlock): AttemptWhereInput[] {
  if (block.status !== "completed" || !block.startedAt || !block.completedAt) {
    return [];
  }

  const payload = readBlockPayload(block);
  const itemIds = getBlockItemIds(payload);
  const attemptIds = payload.checkpointAnswers.map(({ attemptId }) => attemptId);

  const matches: AttemptWhereInput[] = [
    ...(block.lessonId && block.kind === "learn"
      ? [{ fromLesson: true, step: { lessonId: block.lessonId } }]
      : []),
    ...(itemIds.length > 0 ? [{ fromLesson: false, itemId: { in: itemIds } }] : []),
    ...(attemptIds.length > 0 ? [{ id: { in: attemptIds } }] : []),
    ...(payload.sayIt?.attemptId ? [{ id: payload.sayIt.attemptId }] : []),
  ];

  return [
    {
      OR: matches,
      answeredAt: { gte: block.startedAt, lte: block.completedAt },
      studySessionId: block.sessionId,
    },
  ];
}

export async function loadInsightSet({
  goalId,
  setId,
  userId,
}: {
  goalId: string;
  setId: string;
  userId: string;
}) {
  const set = await prisma.goalSet.findFirst({
    select: {
      finishedAt: true,
      stops: {
        select: { block: true },
        where: { block: { session: { goalId, userId }, status: "completed" }, status: "done" },
      },
    },
    where: { finishedAt: { not: null }, goal: { userId }, goalId, id: setId, kind: "lessons" },
  });

  if (!set?.finishedAt) {
    return null;
  }

  const blocks = set.stops.flatMap(({ block }) => block ?? []);

  return {
    answers: { OR: blocks.flatMap((block) => blockAnswers(block)) },
    finishedAt: set.finishedAt,
    ledger: blocks.map(({ id }) => ({ contentIds: { equals: id, path: ["studySessionBlockId"] } })),
  };
}

export type InsightSet = NonNullable<Awaited<ReturnType<typeof loadInsightSet>>>;
