import "server-only";
import { loadProgressAnswers, loadProgressSince } from "../../lesson-player/_utils/lesson-runs";
import { isAnswerableStep } from "../../lesson-player/lesson-run";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { type GoalStop } from "../set-contract";
import { loadEssayTask } from "./essay-block";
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

/** A lesson's answerable screens, and those its unfinished sittings answered, as the player resumes it. */
async function countLessonAnswers({
  client,
  goal,
  lessonId,
  now,
}: Pick<NextContext, "client" | "goal" | "now"> & { lessonId: string }): Promise<StopProgress> {
  const [steps, since] = await Promise.all([
    client.step.findMany({
      select: { id: true, kind: true },
      where: { lessonId, ...CURRENT_STEPS },
    }),
    loadProgressSince({ client, lessonId, until: now, userId: goal.userId }),
  ]);

  const answerable = new Set(steps.filter((step) => isAnswerableStep(step)).map(({ id }) => id));
  const answers = await loadProgressAnswers({ lessonId, since, userId: goal.userId });

  const answered = new Set(
    answers.flatMap(({ stepId }) => (answerable.has(stepId) ? [stepId] : [])),
  );

  return { answerable: answerable.size, answered: answered.size };
}

async function countAnswered({
  block,
  client,
  goal,
  now,
  stop,
}: Pick<NextContext, "client" | "goal" | "now"> & {
  block: StopBlock | undefined;
  stop: ShownSet["stops"][number];
}): Promise<StopProgress> {
  if (block?.status !== "active") {
    return { answerable: null, answered: 0 };
  }

  if (stop.kind === "lesson" && stop.lessonId) {
    return countLessonAnswers({ client, goal, lessonId: stop.lessonId, now });
  }

  const itemIds = getBlockItemIds(readBlockPayload(block));

  const answered =
    itemIds.length > 0
      ? await client.attempt.findMany({
          distinct: ["itemId"],
          select: { id: true },
          where: { itemId: { in: itemIds }, studySessionId: block.sessionId, userId: goal.userId },
        })
      : [];

  return { answerable: null, answered: answered.length };
}

async function loadSize({
  blocks,
  facts,
  goal,
  now,
  readMockPaper,
  set,
}: Pick<NextContext, "facts" | "goal" | "now" | "readMockPaper"> & {
  blocks: Promise<Map<string, StopBlock>>;
  set: ShownSet;
}): Promise<StopContext["size"]> {
  if (set.kind === "mock") {
    const loaded = await blocks;
    const block = loaded.get("mock");

    const day =
      (block && readBlockPayload(block).checkpoint?.mockIdentity)?.day ??
      deferredDay({ facts, number: set.number });

    const { identity, minutes, number, questions, requested, summary, title } = await (readMockPaper
      ? readMockPaper(day)
      : loadMockPaper({ day, goal }));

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
    const test = await buildTopicTest({ facts, goal, now });

    return {
      minutes: test?.estimatedMinutes ?? null,
      number: tests + 1,
      questions: test ? getBlockItemIds(test.payload).length : null,
    };
  }

  if (set.kind === "essay") {
    const task = await loadEssayTask({ facts, goal });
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
  readMockPaper,
  set,
}: NextContext & { set: ShownSet }): Promise<GoalStop[]> {
  const loaded = loadStopBlocks({ client, goal, set });

  const [lessons, blocks, size, holds] = await Promise.all([
    loadLessons({ client, lessonIds: set.stops.flatMap((stop) => stop.lessonId ?? []) }),
    loaded,
    loadSize({ blocks: loaded, facts, goal, now, readMockPaper, set }),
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
          ...(await countAnswered({ block, client, goal, now, stop })),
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
