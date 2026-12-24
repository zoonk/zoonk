import "server-only";
import { param, preparedRead, prisma } from "@zoonk/db";
import { getAnswerTargets } from "../../checkpoints/_utils/checkpoint-answer-evidence";
import { readPlanUnitCalls } from "../../plans/_utils/plan-unit-call-view";
import { type PathItem, isCloser } from "../../plans/path/path-item";
import {
  type PathBlock,
  type PathStageRows,
  getCloserKind,
  isOnlyPathLesson,
} from "../../plans/path/path-stages";
import { getBlockItemIds } from "../../sessions/block-payload";
import { type GoalStop } from "../goal-next-contract";
import { buildTopicTest } from "./block-practice";
import { type CurrentLongTask } from "./current-block";
import { canDeferTurn, findShownTurn, getDatedMockKey } from "./dated-mocks";
import { loadEssayTask } from "./essay-block";
import { type NextContext } from "./goal-agenda";
import { lessonStopProgress } from "./lesson-stop-progress";
import { canDeferMock, loadMockPaper } from "./long-task-size";
import { loadLessonHolds } from "./next-hold";
import { type ActiveBlock, type StopClient } from "./path-facts";
import { type ReturningStop } from "./returning-lesson";
import { findActiveBlock, getUnitMode } from "./stop-target";
import {
  type StopLesson,
  type StopProgress,
  toCloserStop,
  toLessonStop,
  toLongTaskStop,
} from "./stop-view";

const NO_PROGRESS: StopProgress = { answered: 0, screens: null };

const readStopLessons = preparedRead({ lessonIds: param.uuids }, (values) =>
  prisma.orm.public.Lesson.where((row) => row.id.in(values.lessonIds))
    .select("contentRunId", "contentStatus", "description", "id", "title")
    .prepared.all(),
);

async function loadLessons({
  client,
  lessonIds,
}: {
  client: StopClient;
  lessonIds: readonly string[];
}): Promise<Map<string, StopLesson>> {
  const rows = lessonIds.length > 0 ? await readStopLessons({ lessonIds }, client) : [];

  return new Map(
    rows.map(({ contentRunId, contentStatus, id, ...lesson }) => [
      id,
      { ...lesson, writing: contentStatus === "running" && contentRunId !== null },
    ]),
  );
}

type Progress = Pick<NextContext, "client" | "facts" | "goal" | "now">;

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
      ? await context.client.orm.public.Attempt.where({
          studySessionId: block.sessionId,
          userId: context.goal.userId,
        })
          .where(getAnswerTargets(block.payload, itemIds))
          .select("id", "itemId")
          .all()
      : [];

  return { answered: new Set(answered.map(({ id, itemId }) => itemId ?? id)).size, screens: null };
}

function findLessonBlock(active: readonly ActiveBlock[], item: PathItem): ActiveBlock | null {
  return (
    findActiveBlock({ active: [...active], item, unitMode: null }) ??
    active.find(
      (block) =>
        block.kind === "learn" && block.lessonId === item.lessonId && !block.payload.returning,
    ) ??
    null
  );
}

export async function toCloserStopView({
  item,
  stage,
  ...context
}: Progress & { item: PathItem; stage: PathStageRows<PathItem> }): Promise<GoalStop | null> {
  if (!isCloser(item)) {
    return null;
  }

  const { active, calls } = context.facts;
  const unitMode = getUnitMode({ active, calls, item });
  const block = findActiveBlock({ active, item, unitMode });
  const kind = unitMode ?? getCloserKind({ calls, kind: item.kind });

  const [progress, unitCalls] = await Promise.all([
    loadProgress({ ...context, block }),
    kind === "call" ? readPlanUnitCalls({ calls, goal: context.goal, items: [item] }) : null,
  ]);

  return toCloserStop({
    block,
    callMinutes: item.facts?.unitCall?.minutes ?? null,
    characterName: unitCalls?.get(item.key)?.characterName ?? null,
    closes: stage.end === item ? "stage" : "block",
    item,
    kind,
    progress,
  });
}

async function toLessonStops({
  lessons,
  ...context
}: Progress & { lessons: readonly PathItem[] }): Promise<GoalStop[]> {
  const { client, facts, goal, now } = context;

  const [details, holds] = await Promise.all([
    loadLessons({ client, lessonIds: lessons.flatMap((item) => item.lessonId ?? []) }),
    loadLessonHolds({
      client,
      goal,
      lessonIds: lessons.flatMap((item) =>
        item.status === "todo" && item.lessonId ? [item.lessonId] : [],
      ),
      now,
    }),
  ]);

  return Promise.all(
    lessons.map(async (item) => {
      const { key, lessonId, status, title } = item;
      const open = status === "todo" || status === "skipped";
      const block = lessonId && open ? findLessonBlock(facts.active, item) : null;

      return toLessonStop({
        block,
        hold: (lessonId && holds.get(lessonId)) || null,
        item,
        key,
        lesson: (lessonId && details.get(lessonId)) || null,
        lessonId,
        onlyLesson: isOnlyPathLesson({ item, items: facts.items }),
        progress: await loadProgress({ ...context, block, lessonId }),
        title,
      });
    }),
  );
}

export async function toPathStops({
  block: { closer, lessons },
  stage,
  ...context
}: Progress & { block: PathBlock<PathItem>; stage: PathStageRows<PathItem> }): Promise<GoalStop[]> {
  const [stops, closing] = await Promise.all([
    toLessonStops({ ...context, lessons: lessons.filter((item) => item.status !== "skipped") }),
    closer &&
      !context.facts.hiddenPractices.has(closer.key) &&
      toCloserStopView({ ...context, item: closer, stage }),
  ]);

  return closing ? [...stops, closing] : stops;
}

export async function toPathStopView({
  item,
  stage,
  ...context
}: Progress & { item: PathItem; stage: PathStageRows<PathItem> }): Promise<GoalStop | null> {
  if (isCloser(item)) {
    return toCloserStopView({ ...context, item, stage });
  }

  const [stop] = await toLessonStops({ ...context, lessons: [item] });
  return stop ?? null;
}

export async function toReturningStop({
  stop: { active, key, lessonId, title },
  ...context
}: Progress & { stop: ReturningStop }): Promise<GoalStop> {
  const { client, goal, now } = context;

  const [lessons, holds] = await Promise.all([
    loadLessons({ client, lessonIds: [lessonId] }),
    loadLessonHolds({ client, goal, lessonIds: [lessonId], now }),
  ]);

  return toLessonStop({
    block: active,
    hold: holds.get(lessonId) ?? null,
    item: null,
    key,
    lesson: lessons.get(lessonId) ?? null,
    lessonId,
    progress: await loadProgress({ ...context, block: active, lessonId }),
    title,
  });
}

async function loadSize({
  facts,
  goal,
  longTask: { active, movedDay, task },
  now,
  readBlueprint,
}: Pick<NextContext, "facts" | "goal" | "now" | "readBlueprint"> & {
  longTask: CurrentLongTask;
}): Promise<Parameters<typeof toLongTaskStop>[0]["size"]> {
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

  if (task.kind === "test") {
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

  const essay = await loadEssayTask({ facts, goal, readBlueprint });
  return { minutes: essay?.minutes ?? null, number: null, questions: null };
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
