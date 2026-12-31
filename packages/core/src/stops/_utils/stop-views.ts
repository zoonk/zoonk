import "server-only";
import { getAnswerTargets } from "../../checkpoints/_utils/checkpoint-answer-evidence";
import { loadLessonCovers } from "../../library/lessons/lesson-covers";
import { readPlanUnitCalls } from "../../plans/_utils/plan-unit-call-view";
import { type PathItem, isCloser } from "../../plans/path/path-item";
import { getCloserKind } from "../../plans/path/path-stages";
import { type Stage, findClosedStage } from "../../plans/path/stages";
import { getBlockItemIds } from "../../sessions/block-payload";
import { type GoalStop } from "../goal-next-contract";
import { type CurrentLongTask } from "./current-block";
import { canDeferTurn, findShownTurn, getDatedMockKey } from "./dated-mocks";
import { loadEssayTask } from "./essay-block";
import { type NextContext } from "./goal-agenda";
import { lessonStopProgress } from "./lesson-stop-progress";
import { canDeferMock, loadMockPaper } from "./long-task-size";
import { loadLessonHolds } from "./next-hold";
import { type ActiveBlock } from "./path-facts";
import { type ReturningStop } from "./returning-lesson";
import { canSkipLesson, getShownBlock } from "./shown-block";
import { findActiveBlock } from "./stop-target";
import { type StopProgress, toCloserStop, toLessonStop, toLongTaskStop } from "./stop-view";
import { buildTopicTest } from "./topic-test";

const NO_PROGRESS: StopProgress = { answered: 0, screens: null };

type Progress = Pick<NextContext, "client" | "facts" | "goal" | "lessonUsage" | "now">;

async function loadProgress({
  block,
  lessonId,
  ...context
}: Progress & { block: ActiveBlock | null; lessonId?: string | null }): Promise<StopProgress> {
  if (!block) {
    return NO_PROGRESS;
  }

  if (lessonId) {
    return lessonStopProgress({ ...context, lessonId });
  }

  const itemIds = getBlockItemIds(block.payload);

  const answered =
    itemIds.length > 0
      ? await context.client.query.attempts.findMany({
          columns: { id: true, itemId: true },
          where: {
            OR: getAnswerTargets(block.payload, itemIds),
            studySessionId: block.sessionId,
            userId: context.goal.userId,
          },
        })
      : [];

  return { answered: new Set(answered.map(({ id, itemId }) => itemId ?? id)).size, screens: null };
}

function findLessonBlock(active: readonly ActiveBlock[], item: PathItem): ActiveBlock | null {
  return (
    findActiveBlock({ active: [...active], item }) ??
    active.find(
      (block) =>
        block.kind === "learn" && block.lessonId === item.lessonId && !block.payload.returning,
    ) ??
    null
  );
}

export async function toCloserStopView({
  item,
  ...context
}: Progress & { item: PathItem }): Promise<GoalStop | null> {
  if (!isCloser(item)) {
    return null;
  }

  const { active, calls, items } = context.facts;
  const kind = getCloserKind(item.kind);
  const block = findActiveBlock({ active, item });

  const [progress, unitCalls] = await Promise.all([
    loadProgress({ ...context, block }),
    kind === "call" ? readPlanUnitCalls({ calls, goal: context.goal, items: [item] }) : null,
  ]);

  const call = unitCalls?.get(item.key);

  return toCloserStop({
    block,
    callMinutes: item.facts?.unitCall?.minutes ?? null,
    characterName: call?.characterName ?? null,
    item,
    kind,
    line: call?.situation ?? null,
    progress,
    stageNumber: findClosedStage({ items, key: item.key })?.number ?? null,
  });
}

async function toLessonStops({
  lessons,
  ...context
}: Progress & { lessons: readonly PathItem[] }): Promise<GoalStop[]> {
  const { client, facts } = context;

  const [details, holds] = await Promise.all([
    loadLessonCovers({ client, lessonIds: lessons.flatMap((item) => item.lessonId ?? []) }),
    loadLessonHolds({
      ...context,
      lessonIds: lessons.flatMap((item) =>
        item.status === "todo" && item.lessonId ? [item.lessonId] : [],
      ),
    }),
  ]);

  const known = new Set(facts.settings.knownTopics);

  return Promise.all(
    lessons.map(async (item) => {
      const { key, lessonId, skillId, status, title } = item;
      const open = status === "todo" || status === "skipped";
      const block = lessonId && open ? findLessonBlock(facts.active, item) : null;
      const canSkip = canSkipLesson({ item, items: facts.items });

      return toLessonStop({
        block,
        canSkip,
        canSkipTopic:
          canSkip && !block && status === "todo" && skillId !== null && known.has(skillId),
        hold: (lessonId && holds.get(lessonId)) || null,
        item,
        key,
        lesson: (lessonId && details.get(lessonId)) || null,
        lessonId,
        progress: await loadProgress({ ...context, block, lessonId }),
        title,
      });
    }),
  );
}

export async function toPathStops({
  stage,
  ...context
}: Progress & { stage: Pick<Stage<PathItem>, "closer" | "lessons" | "practice"> }): Promise<
  GoalStop[]
> {
  const { closers, lessons } = getShownBlock(stage);

  const [stops, closing] = await Promise.all([
    toLessonStops({ ...context, lessons }),
    Promise.all(closers.map((item) => toCloserStopView({ ...context, item }))),
  ]);

  return [...stops, ...closing.filter((stop) => stop !== null)];
}

export async function toPathStopView({
  item,
  ...context
}: Progress & { item: PathItem }): Promise<GoalStop | null> {
  if (isCloser(item)) {
    return toCloserStopView({ ...context, item });
  }

  const [stop] = await toLessonStops({ ...context, lessons: [item] });
  return stop ?? null;
}

export async function toReturningStop({
  stop: { active, key, lessonId, title },
  ...context
}: Progress & { stop: ReturningStop }): Promise<GoalStop> {
  const [lessons, holds] = await Promise.all([
    loadLessonCovers({ client: context.client, lessonIds: [lessonId] }),
    loadLessonHolds({ ...context, lessonIds: [lessonId] }),
  ]);

  return toLessonStop({
    block: active,
    canSkip: true,
    hold: holds.get(lessonId) ?? null,
    item: null,
    key,
    lesson: lessons.get(lessonId) ?? null,
    lessonId,
    progress: await loadProgress({ ...context, block: active, lessonId }),
    title,
  });
}

type LongTaskSize = Parameters<typeof toLongTaskStop>[0]["size"];

async function loadEssaySize({
  active,
  ...context
}: Parameters<typeof loadEssayTask>[0] & Pick<CurrentLongTask, "active">): Promise<LongTaskSize> {
  const essay = await loadEssayTask({ ...context, taskKey: active?.payload.writing?.taskKey });

  return {
    minutes: essay?.minutes ?? null,
    number: null,
    questions: null,
    title: essay?.test ?? null,
  };
}

async function loadSize({
  facts,
  goal,
  longTask: { active, movedDay, task },
  now,
  readBlueprint,
}: Pick<NextContext, "facts" | "goal" | "now" | "readBlueprint"> & {
  longTask: CurrentLongTask;
}): Promise<LongTaskSize> {
  if (task.kind === "mock") {
    const { identity, minutes, number, questions, requested, summary, title } = await loadMockPaper(
      {
        day: active?.payload.checkpoint?.mockIdentity?.day ?? movedDay,
        goal,
        known: { blueprint: readBlueprint?.(), picks: facts.settings },
      },
    );

    return {
      minutes,
      number,
      paper: {
        canDefer: !active && canDeferMock(facts),
        day: identity.day,
        requested: !active && requested,
      },
      questions: questions || null,
      summary,
      title,
    };
  }

  if (task.kind === "essay") {
    return loadEssaySize({ active, facts, goal, readBlueprint });
  }

  const before =
    facts.longTask?.records.filter(
      (record) => record.kind === "test" && record.lessons < task.lessons,
    ).length ?? 0;

  const test = await buildTopicTest({ facts, goal, now, readBlueprint });

  return {
    minutes: test?.estimatedMinutes ?? null,
    number: before + 1,
    questions: test ? getBlockItemIds(test.payload).length : null,
  };
}

export async function toLongTaskStopView({
  longTask,
  readBlueprint,
  ...context
}: Progress &
  Pick<NextContext, "readBlueprint"> & { longTask: CurrentLongTask }): Promise<GoalStop> {
  const { active, key, task } = longTask;

  const [progress, size] = await Promise.all([
    loadProgress({ ...context, block: active }),
    loadSize({ ...context, longTask, readBlueprint }),
  ]);

  return toLongTaskStop({ block: active, key, kind: task.kind, progress, size });
}

/**
 * The mock the learner dated that they meet now, beside their block: the exam's whole real paper
 * for its day, sized as any mock stop. Null when none is due or under way.
 */
export async function toDatedMockStopView({
  readBlueprint,
  ...context
}: Progress & Pick<NextContext, "readBlueprint">): Promise<GoalStop | null> {
  const { facts, goal } = context;
  const turn = findShownTurn(facts.turns);

  if (!turn) {
    return null;
  }

  const active = facts.active.find((block) => block.id === turn.blockId) ?? null;

  const [progress, paper] = await Promise.all([
    loadProgress({ ...context, block: active }),
    loadMockPaper({
      day: turn.day,
      goal,
      known: { blueprint: readBlueprint?.(), picks: facts.settings },
    }),
  ]);

  return toLongTaskStop({
    block: active,
    key: getDatedMockKey(turn.id),
    kind: "mock",
    progress,
    size: {
      minutes: paper.minutes,
      number: paper.number,
      paper: {
        canDefer: !active && canDeferTurn({ goal, today: facts.today }),
        day: paper.identity.day,
        requested: !active && paper.requested,
      },
      questions: paper.questions || null,
      summary: paper.summary,
      title: paper.title,
    },
  });
}
