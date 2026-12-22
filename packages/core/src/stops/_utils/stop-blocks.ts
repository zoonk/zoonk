import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getPassMark } from "../../checkpoints/checkpoint-rules";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { ensureGoalExamWords } from "../../library/exams/words/ensure-exam-words";
import { type PathItem } from "../../plans/path/path-item";
import { type PathBlock } from "../../plans/path/path-stages";
import { DEFAULT_LESSON_MINUTES } from "../../plans/path/plan-units";
import { getSkippedSkillIds } from "../../sessions/_utils/review-skills";
import { type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import {
  TOPIC_TEST_QUESTIONS,
  buildBlockPractice,
  buildTopicTest,
  getBlockPracticeQuestions,
  loadLessonSkillIds,
} from "./block-practice";
import { loadBlockTitle } from "./block-title";
import { type CurrentLongTask } from "./current-block";
import { buildDailyReview, getReviewMinutes, toReviewPayload } from "./daily-review";
import { planEssay } from "./essay-block";
import { planFight, planUnitCall } from "./fight-block";
import { buildLanguagePractice } from "./language-practice";
import { loadMockPaper } from "./long-task-size";
import { type PathFacts } from "./path-facts";
import { isPlayStop, planPlayStop } from "./play-sets";
import {
  type ReturningLesson,
  findReturningLessonId,
  toReturningPayload,
} from "./returning-lesson";
import { type StopBlockPlan, type StopInput, getAskedLessonIds } from "./stop-block-plan";
import { type PathStop, type StopTarget } from "./stop-target";

async function loadLessonBlock({
  goal,
  lessonId,
  toPayload,
}: {
  goal: Goal;
  lessonId: string;
  toPayload: (lesson: { skills: { skillId: string }[]; title: string }) => BlockPayload;
}): Promise<StopBlockPlan> {
  const lesson = await prisma.lesson.findFirst({
    select: {
      canDo: true,
      estimatedMinutes: true,
      skills: { select: { skillId: true } },
      title: true,
    },
    where: { ...startableLessonWhere(goal.userId), id: lessonId },
  });

  if (!lesson) {
    const row = await prisma.lesson.findUnique({
      select: { setAsideAt: true },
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
        planSkillId: item.skillId,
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
  const lessonId = await findReturningLessonId({ facts, returning, userId: goal.userId });

  return lessonId
    ? loadLessonBlock({
        goal,
        lessonId,
        toPayload: (lesson) => toReturningPayload({ lesson, returning }),
      })
    : { status: "gone" };
}

async function loadAskedSkillIds({
  facts,
  lessonIds,
}: {
  facts: PathFacts;
  lessonIds: readonly string[];
}): Promise<string[]> {
  const asked = await loadLessonSkillIds(lessonIds);

  // A subject removed after its lessons were studied leaves the practice, unless it was all of it.
  const skipped = getSkippedSkillIds(facts);
  const kept = asked.filter((skillId) => !skipped.has(skillId));

  return kept.length > 0 ? kept : asked;
}

function stopFields({ id, key }: PathItem): Pick<BlockPayload, "planItemId" | "planItemKey"> {
  return { planItemId: id, planItemKey: key };
}

const EARLIER_LESSONS = 4;

/**
 * Asks about the lessons the learner studied in the block, else the ones it plans, else the latest
 * ones they studied before it.
 */
async function buildUnitPractice({
  facts,
  goal,
  lessons,
}: StopInput & { lessons: readonly PathItem[] }) {
  const planned = lessons.flatMap((item) => item.lessonId ?? []);

  const earlier = facts.items
    .flatMap((item) => (item.lessonId && item.status === "done" ? [item.lessonId] : []))
    .filter((lessonId) => !planned.includes(lessonId))
    .slice(-EARLIER_LESSONS);

  const ask = (lessonIds: readonly string[]) => buildLanguagePractice({ facts, goal, lessonIds });

  return (await ask(getAskedLessonIds(lessons))) ?? (await ask(planned)) ?? (await ask(earlier));
}

/**
 * Questions on `lessons` in place of what closes them, named by the block it closes; finishing it
 * completes the stop.
 */
async function planPractice({
  block,
  item,
  lessons,
  ...input
}: StopInput & {
  block: PathBlock<PathItem>;
  item: PathItem;
  lessons: readonly PathItem[];
}): Promise<StopBlockPlan> {
  const { facts, goal, now, readBlueprint } = input;

  const skillIds =
    goal.kind === "language"
      ? []
      : await loadAskedSkillIds({ facts, lessonIds: getAskedLessonIds(lessons) });

  const [practice, title] = await Promise.all([
    goal.kind === "language"
      ? buildUnitPractice({ ...input, lessons })
      : buildBlockPractice({ facts, goal, now, readBlueprint, skillIds }),
    loadBlockTitle({ block, client: prisma, facts }),
  ]);

  return practice
    ? {
        block: {
          canDo: null,
          estimatedMinutes: practice.estimatedMinutes,
          kind: "practice",
          lessonId: null,
          payload: { ...practice.payload, ...stopFields(item), title },
        },
        starts: true,
        status: "ready",
      }
    : { questions: getBlockPracticeQuestions(facts), skillIds, status: "questionsNotWritten" };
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
          weeklyActivity: "mockExam",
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
  const { block, item, stage, unitMode } = input.stop;

  if (isPlayStop(input)) {
    return planPlayStop(input);
  }

  if (item.kind === "boss") {
    const fight = { ...input, item, lessons: stage.items.filter((row) => row.kind === "lesson") };
    return input.asPractice ? planPractice({ ...fight, block }) : planFight(fight);
  }

  if (unitMode === "call") {
    return planUnitCall({ goal: input.goal, item });
  }

  return item.kind === "lesson"
    ? planLesson(input)
    : planPractice({ ...input, block, item, lessons: block.lessons });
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

export async function planReviewBlock({
  facts,
  goal,
  readBlueprint,
}: Pick<StopInput, "facts" | "goal" | "readBlueprint">): Promise<StopBlockPlan> {
  const review = await buildDailyReview({ facts, goal, readBlueprint });

  return review
    ? {
        block: {
          canDo: null,
          estimatedMinutes: getReviewMinutes(review),
          kind: "review",
          lessonId: null,
          payload: toReviewPayload(review),
        },
        starts: true,
        status: "ready",
      }
    : { status: "gone" };
}
