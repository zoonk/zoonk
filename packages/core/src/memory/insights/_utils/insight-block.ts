import "server-only";
import { type AttemptWhereInput, type StudySessionBlock, prisma } from "@zoonk/db";
import { loadPathItems } from "../../../plans/path/path-items";
import { getBlockItemIds, readBlockPayload } from "../../../sessions/block-payload";
import { findBlockPlace, listBlockItems } from "../../../stops/_utils/current-block";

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

export async function loadInsightBlock({
  goalId,
  itemId,
  userId,
}: {
  goalId: string;
  itemId: string;
  userId: string;
}) {
  const items = (await loadPathItems({ goalId })) ?? [];
  const item = items.find(({ id }) => id === itemId);
  const place = item && findBlockPlace(items, item.key);

  if (!place) {
    return null;
  }

  const blocks = await prisma.studySessionBlock.findMany({
    where: {
      OR: listBlockItems(place.block).flatMap(({ id }) =>
        id ? [{ payload: { equals: id, path: ["planItemId"] } }] : [],
      ),
      session: { goalId, userId },
      status: "completed",
    },
  });

  const finishedAt = Math.max(...blocks.map((block) => block.completedAt?.getTime() ?? 0));

  return blocks.length > 0
    ? {
        answers: { OR: blocks.flatMap((block) => blockAnswers(block)) },
        finishedAt: new Date(finishedAt),
        ledger: blocks.map(({ id }) => ({
          contentIds: { equals: id, path: ["studySessionBlockId"] },
        })),
      }
    : null;
}

export type InsightBlock = NonNullable<Awaited<ReturnType<typeof loadInsightBlock>>>;
