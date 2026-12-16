import "server-only";
import { getAnswerTargets } from "../../checkpoints/_utils/checkpoint-answer-evidence";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { type GoalStop } from "../set-contract";
import { loadEssayTask } from "./essay-block";
import { lessonStopProgress } from "./lesson-stop-progress";
import { type NextContext, type ShownSet } from "./load-goal-next";
import { canDeferMock, deferredDay, loadMockPaper } from "./long-task-size";
import { loadLessonHolds } from "./next-hold";
import { isRequiredSet } from "./planned-set";
import { type SetClient } from "./set-facts";
import { buildTopicTest } from "./set-practice";
import {
  type StopBlock,
  type StopContext,
  type StopLesson,
  type StopProgress,
  toStopView,
} from "./stop-view";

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
  facts,
  goal,
  now,
  stop,
}: Pick<NextContext, "client" | "facts" | "goal" | "now"> & {
  block: StopBlock | undefined;
  stop: ShownSet["stops"][number];
}): Promise<StopProgress> {
  if (block?.status !== "active") {
    return { answered: 0, screens: null };
  }

  if (stop.kind === "lesson" && stop.lessonId) {
    return lessonStopProgress({ client, facts, goal, lessonId: stop.lessonId, now });
  }

  const payload = readBlockPayload(block);
  const itemIds = getBlockItemIds(payload);

  const answered =
    itemIds.length > 0
      ? await client.attempt.findMany({
          select: { id: true, itemId: true },
          where: {
            OR: getAnswerTargets(payload, itemIds),
            studySessionId: block.sessionId,
            userId: goal.userId,
          },
        })
      : [];

  return { answered: new Set(answered.map(({ id, itemId }) => itemId ?? id)).size, screens: null };
}

async function loadSize({
  blocks,
  facts,
  goal,
  now,
  readBlueprint,
  set,
}: Pick<NextContext, "facts" | "goal" | "now" | "readBlueprint"> & {
  blocks: Promise<Map<string, StopBlock>>;
  set: ShownSet;
}): Promise<StopContext["size"]> {
  if (set.kind === "mock") {
    const loaded = await blocks;
    const block = loaded.get("mock");

    const day =
      (block && readBlockPayload(block).checkpoint?.mockIdentity)?.day ??
      deferredDay({ facts, number: set.number });

    const { identity, minutes, number, questions, requested, summary, title } = await loadMockPaper(
      { day, goal, known: { blueprint: readBlueprint?.(), picks: facts.settings } },
    );

    return {
      minutes,
      number,
      paper: {
        canDefer: !block && canDeferMock(facts),
        day: identity.day,
        requested: !block && requested,
      },
      questions: questions || null,
      summary,
      title,
    };
  }

  if (set.kind === "test") {
    const tests = facts.sets.filter((past) => past.kind === "test" && past.finishedAt).length;
    const test = await buildTopicTest({ facts, goal, now, readBlueprint });

    return {
      minutes: test?.estimatedMinutes ?? null,
      number: tests + 1,
      questions: test ? getBlockItemIds(test.payload).length : null,
    };
  }

  if (set.kind === "essay") {
    const task = await loadEssayTask({ facts, goal, readBlueprint });
    return { minutes: task?.minutes ?? null, number: null, questions: null };
  }

  return null;
}

/** The set's stops as a screen reads them, each with its lesson and its block. */
export async function toStopViews({
  client,
  facts,
  goal,
  now,
  readBlueprint,
  set,
}: NextContext & { set: ShownSet }): Promise<GoalStop[]> {
  const loaded = loadStopBlocks({ client, goal, set });

  const [lessons, blocks, size, holds] = await Promise.all([
    loadLessons({ client, lessonIds: set.stops.flatMap((stop) => stop.lessonId ?? []) }),
    loaded,
    loadSize({ blocks: loaded, facts, goal, now, readBlueprint, set }),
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

  const required = isRequiredSet({
    phaseChallengesRequired: facts.phaseChallengesRequired,
    stops: set.stops,
  });

  return Promise.all(
    set.stops.map(async (stop) => {
      const block = blocks.get(stop.key);

      return toStopView({
        context: {
          ...(await countAnswered({ block, client, facts, goal, now, stop })),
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
