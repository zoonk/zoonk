import "server-only";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { type GoalStop } from "../set-contract";
import { type NextContext, type ShownSet } from "./load-goal-next";
import { loadMockPaper } from "./long-task-size";
import { loadLessonHolds } from "./next-hold";
import { type SetClient } from "./set-facts";
import { buildTopicTest } from "./set-practice";
import { type StopBlock, type StopContext, type StopLesson, toStopView } from "./stop-view";

async function loadLessons({
  client,
  lessonIds,
}: {
  client: SetClient;
  lessonIds: readonly string[];
}): Promise<Map<string, StopLesson>> {
  const rows =
    lessonIds.length > 0
      ? await client.lesson.findMany({
          select: {
            contentRunId: true,
            contentStatus: true,
            description: true,
            estimatedMinutes: true,
            id: true,
            title: true,
          },
          where: { id: { in: [...lessonIds] } },
        })
      : [];

  return new Map(
    rows.map(({ contentRunId, contentStatus, id, ...lesson }) => [
      id,
      { ...lesson, writing: contentStatus === "running" && contentRunId !== null },
    ]),
  );
}

/**
 * A stop's block: the one it started, or, before its set opens, a lesson of the goal that's under
 * way, such as one started on a day the previous release built.
 */
async function loadStopBlocks({
  client,
  goal,
  set,
}: Pick<NextContext, "client" | "goal"> & { set: ShownSet }): Promise<Map<string, StopBlock>> {
  const blockIds = set.stops.flatMap((stop) => stop.blockId ?? []);

  const lessonIds = set.stops.flatMap((stop) =>
    stop.blockId || !stop.lessonId || (stop.status ?? "todo") !== "todo" ? [] : [stop.lessonId],
  );

  if (blockIds.length === 0 && lessonIds.length === 0) {
    return new Map();
  }

  const blocks = await client.studySessionBlock.findMany({
    orderBy: { startedAt: "desc" },
    select: {
      estimatedMinutes: true,
      id: true,
      lessonId: true,
      payload: true,
      sessionId: true,
      startedAt: true,
      status: true,
    },
    where: {
      OR: [
        { id: { in: blockIds } },
        {
          kind: "learn",
          lessonId: { in: lessonIds },
          session: { goalId: goal.id },
          status: "active",
        },
      ],
    },
  });

  return new Map(
    set.stops.flatMap((stop) => {
      const block = stop.blockId
        ? blocks.find((row) => row.id === stop.blockId)
        : blocks.find((row) => row.lessonId === stop.lessonId && row.status === "active");

      return block ? [[stop.key, block]] : [];
    }),
  );
}

async function countAnswered({
  block,
  client,
  goal,
}: Pick<NextContext, "client" | "goal"> & { block: StopBlock | undefined }): Promise<number> {
  if (block?.status !== "active") {
    return 0;
  }

  const itemIds = getBlockItemIds(readBlockPayload(block));

  const answered = await client.attempt.findMany({
    distinct: itemIds.length > 0 ? ["itemId"] : ["stepId"],
    select: { id: true },
    where:
      itemIds.length > 0
        ? { itemId: { in: itemIds }, studySessionId: block.sessionId, userId: goal.userId }
        : { fromLesson: true, studySessionId: block.sessionId, userId: goal.userId },
  });

  return answered.length;
}

async function loadSize({
  facts,
  goal,
  now,
  set,
}: Pick<NextContext, "facts" | "goal" | "now"> & { set: ShownSet }): Promise<StopContext["size"]> {
  if (set.kind === "mock") {
    const { minutes, number, questions } = await loadMockPaper({ goal });
    return { minutes, number, questions };
  }

  if (set.kind === "test") {
    const tests = facts.sets.filter((past) => past.kind === "test" && past.finishedAt).length;
    const test = await buildTopicTest({ facts, goal, now });

    return {
      minutes: test?.estimatedMinutes ?? null,
      number: tests + 1,
      questions: test ? getBlockItemIds(test.payload).length : null,
    };
  }

  return null;
}

/** The set's stops as a screen reads them, each with its lesson and its block. */
export async function toStopViews({
  client,
  facts,
  goal,
  now,
  set,
}: NextContext & { set: ShownSet }): Promise<GoalStop[]> {
  const [lessons, blocks, size, holds] = await Promise.all([
    loadLessons({ client, lessonIds: set.stops.flatMap((stop) => stop.lessonId ?? []) }),
    loadStopBlocks({ client, goal, set }),
    loadSize({ facts, goal, now, set }),
    loadLessonHolds({
      client,
      goal,
      lessonIds: set.stops.flatMap((stop) =>
        stop.kind === "lesson" && stop.lessonId && (stop.status ?? "todo") === "todo"
          ? [stop.lessonId]
          : [],
      ),
      now,
    }),
  ]);

  const required = set.stops.every((stop) => stop.kind === "phaseEvent");

  return Promise.all(
    set.stops.map(async (stop) => {
      const block = blocks.get(stop.key);

      return toStopView({
        context: {
          answered: await countAnswered({ block, client, goal }),
          block: block ?? null,
          goalKind: goal.kind,
          hold: (stop.lessonId && holds.get(stop.lessonId)) || null,
          lesson: stop.lessonId ? (lessons.get(stop.lessonId) ?? null) : null,
          required,
          size,
        },
        stop,
      });
    }),
  );
}
