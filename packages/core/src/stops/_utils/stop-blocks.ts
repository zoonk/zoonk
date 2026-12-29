import "server-only";
import { type Goal, db } from "@zoonk/db";
import { getPassMark } from "../../checkpoints/checkpoint-rules";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { ensureGoalExamWords } from "../../library/exams/words/ensure-exam-words";
import { DEFAULT_LESSON_MINUTES } from "../../plans/path/plan-units";
import { type BlockPayload, getBlockItemIds, toBlockPayload } from "../../sessions/block-payload";
import { type CurrentLongTask } from "./current-block";
import { type DailyReview, getReviewMinutes, toReviewPayload } from "./daily-review";
import { type EasyRound, buildEasyRound, toEasyRoundPayload } from "./easy-round";
import { planEssay } from "./essay-block";
import { planFight, planUnitCall } from "./fight-block";
import { loadMockPaper } from "./long-task-size";
import { planPlayStop } from "./play-sets";
import {
  type ReturningLesson,
  findReturningLessonId,
  toReturningPayload,
} from "./returning-lesson";
import { toBlockScreens } from "./review-screens";
import { type StopBlockPlan, type StopInput } from "./stop-block-plan";
import { type PathStop, type StopTarget } from "./stop-target";
import { TOPIC_TEST_QUESTIONS, buildTopicTest } from "./topic-test";

async function loadLessonBlock({
  goal,
  lessonId,
  toPayload,
}: {
  goal: Goal;
  lessonId: string;
  toPayload: (lesson: { skills: { skillId: string }[]; title: string }) => BlockPayload;
}): Promise<StopBlockPlan> {
  const lesson = await db.query.lessons.findFirst({
    columns: { canDo: true, estimatedMinutes: true, title: true },
    where: { ...startableLessonWhere(goal.userId), id: lessonId },
    with: { skills: { columns: { skillId: true } } },
  });

  if (!lesson) {
    const row = await db.query.lessons.findFirst({
      columns: { setAsideAt: true },
      where: { id: lessonId },
    });

    return row && row.setAsideAt === null
      ? { lessonId, status: "lessonNotWritten" }
      : { status: "gone" };
  }

  return {
    block: {
      canDo: lesson.canDo,
      estimatedMinutes: Math.max(1, lesson.estimatedMinutes || DEFAULT_LESSON_MINUTES),
      kind: "learn",
      lessonId,
      payload: toPayload(lesson),
    },
    starts: true,
    status: "ready",
  };
}

function planLesson({ goal, stop: { item } }: StopInput & { stop: PathStop }) {
  return loadLessonBlock({
    goal,
    lessonId: item.lessonId ?? "",
    toPayload: (lesson) =>
      toBlockPayload({
        chapterId: item.chapterId,
        planItemId: item.id,
        planItemKey: item.key,
        skillIds: lesson.skills.map((skill) => skill.skillId),
        title: lesson.title,
      }),
  });
}

async function planReturningLesson({
  facts,
  goal,
  returning,
}: StopInput & { returning: ReturningLesson }): Promise<StopBlockPlan> {
  const lessonId = await findReturningLessonId({ facts, goal, returning });

  return lessonId
    ? loadLessonBlock({
        goal,
        lessonId,
        toPayload: (lesson) => toReturningPayload({ lesson, returning }),
      })
    : { status: "gone" };
}

/**
 * A mock's block: the exam's whole real paper of `day`, the one its turn falls on when undefined.
 * `longTask` marks a mock the plan brought on its own; a dated one's sitting is counted by its turn.
 */
async function planMockBlock({
  day,
  facts,
  goal,
  longTask,
  readBlueprint,
}: Pick<StopInput, "facts" | "goal" | "readBlueprint"> & {
  day: number | null | undefined;
  longTask?: CurrentLongTask["task"];
}): Promise<StopBlockPlan> {
  // The sitting reads the exam's words in the learner's language, as any mock's start does.
  await ensureGoalExamWords(goal);

  const paper = await loadMockPaper({
    day,
    goal,
    known: { blueprint: readBlueprint?.(), picks: facts.settings },
  });

  return {
    block: {
      canDo: null,
      estimatedMinutes: Math.max(1, Math.round(paper.minutes)),
      kind: "checkpoint",
      lessonId: null,
      payload: toBlockPayload({
        checkpoint: {
          kind: "weekly",
          mock: true,
          mockIdentity: paper.identity,
          mockQuestions: paper.questions,
          passMark: getPassMark(paper.questions),
          rematch: false,
          timeLimitMinutes: paper.minutes,
        },
        longTask,
        skillIds: facts.graph.skills.map((skill) => skill.skillId),
      }),
    },
    starts: true,
    status: "ready",
  };
}

function planMock({
  longTask,
  ...input
}: StopInput & { longTask: CurrentLongTask }): Promise<StopBlockPlan> {
  return planMockBlock({ ...input, day: longTask.movedDay, longTask: longTask.task });
}

async function planTest({
  facts,
  goal,
  longTask,
  now,
  readBlueprint,
}: StopInput & { longTask: CurrentLongTask }): Promise<StopBlockPlan> {
  const test = await buildTopicTest({ facts, goal, now, readBlueprint });

  return test
    ? {
        block: {
          canDo: null,
          estimatedMinutes: test.estimatedMinutes,
          kind: "practice",
          lessonId: null,
          payload: { ...test.payload, longTask: longTask.task },
        },
        starts: true,
        status: "ready",
      }
    : {
        questions: TOPIC_TEST_QUESTIONS,
        skillIds: facts.graph.skills.map((skill) => skill.skillId),
        status: "questionsNotWritten",
      };
}

function planLongTask(input: StopInput & { longTask: CurrentLongTask }): Promise<StopBlockPlan> {
  const { kind } = input.longTask.task;

  if (kind === "mock") {
    return planMock(input);
  }

  return kind === "essay" ? planEssay(input) : planTest(input);
}

function planPathStop(input: StopInput & { stop: PathStop }): Promise<StopBlockPlan> {
  const { item, stage } = input.stop;

  switch (item.kind) {
    case "practice":
      return planPlayStop(input);
    case "boss":
      return planFight({
        ...input,
        item,
        lessons: stage.items.filter((row) => row.kind === "lesson"),
      });
    case "checkpoint":
      return planUnitCall({ goal: input.goal, item });
    case "chapter":
    case "lesson":
      return planLesson(input);
    default:
      return item.kind satisfies never;
  }
}

/**
 * The block a stop starts with, built from what's written now. It reads only: nothing is created
 * until the start's transaction saves it.
 */
export function planStopBlock({
  target,
  ...input
}: StopInput & {
  target: Exclude<StopTarget, { kind: "changed" | "mistakes" | "review" }>;
}): Promise<StopBlockPlan> {
  switch (target.kind) {
    case "easyRound":
      return planEasyRound({ ...input, round: target.round });
    case "path":
      return planPathStop({ ...input, stop: target });
    case "longTask":
      return planLongTask({ ...input, longTask: target.longTask });
    case "returning":
      return planReturningLesson({ ...input, returning: target.returning });
    case "turn":
      return planMockBlock({ ...input, day: target.turn.day });
    default:
      return target satisfies never;
  }
}

async function planEasyRound({
  facts: { items },
  goal,
  round,
}: StopInput & { round: EasyRound }): Promise<StopBlockPlan> {
  const content = await buildEasyRound({ goal, items, round });

  return content
    ? {
        block: {
          canDo: null,
          estimatedMinutes: getReviewMinutes({ capsules: [], questions: content.questions.length }),
          kind: "review",
          lessonId: null,
          payload: toEasyRoundPayload({ content, round }),
        },
        starts: true,
        status: "ready",
      }
    : { status: "gone" };
}

export async function planReviewBlock({
  review,
  userId,
}: {
  review: DailyReview | null;
  userId: string;
}): Promise<StopBlockPlan> {
  if (!review) {
    return { status: "gone" };
  }

  const payload = toReviewPayload(review);
  const itemIds = getBlockItemIds(payload);

  return {
    block: {
      canDo: null,
      estimatedMinutes: getReviewMinutes(review),
      kind: "review",
      lessonId: null,
      payload: review.lines
        ? { ...payload, screens: await toBlockScreens({ itemIds, lines: review.lines, userId }) }
        : payload,
    },
    starts: true,
    status: "ready",
  };
}
