import "server-only";
import { type Goal, type StudySessionBlock, prisma } from "@zoonk/db";
import { findLastCheckpointResult } from "../../checkpoints/_utils/checkpoint-results";
import { getCheckpointMinutes } from "../../checkpoints/checkpoint-minutes";
import {
  CHECKPOINT_QUESTIONS,
  WEEKLY_TRICKSTER_QUESTIONS,
  getPassMark,
} from "../../checkpoints/checkpoint-rules";
import { loadBossSkillIds } from "../../checkpoints/stop-questions";
import { loadSessionProduce } from "../../exams/essays/_utils/load-produce";
import { toProduceBlock } from "../../exams/essays/produce-block";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../../language/conversations/conversation-rules";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { DEFAULT_LESSON_MINUTES } from "../../plans/planner/plan-units";
import { type BlockPayload, readBlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { type StudyBlockOpening } from "../../sessions/open-block-contract";
import { buildDailyReview, getReviewMinutes, toReviewPayload } from "./daily-review";
import { getTestSize, loadMockPaper } from "./long-task-size";
import { type PlannedStop } from "./planned-set";
import { type SetFacts } from "./set-facts";
import { buildSetPractice, buildTopicTest, loadLessonSkillIds } from "./set-practice";

/** How many sets back the Trickster's short fight reaches: the sets since the last one. */
const TRICKSTER_SETS = 3;

export type StopBlockData = Pick<StudySessionBlock, "canDo" | "kind" | "lessonId"> & {
  estimatedMinutes: number;
  payload: BlockPayload;
};

export type StopBlockPlan =
  | {
      block: StopBlockData;
      /** A language goal's call starts on its own screen, so its block waits there. */
      starts: boolean;
      status: "ready";
    }
  | { lessonId: string; status: "lessonNotWritten" }
  /** The stop has nothing to serve, so it's passed over as if skipped. */
  | { status: "nothing" };

/** The set a stop belongs to, opened or not: what its block is built from. */
export type StopSet = {
  id: string | null;
  number: number;
  phase: number;
  stops: readonly Pick<PlannedStop, "key" | "kind" | "lessonId">[];
};

type StopInput = { facts: SetFacts; goal: Goal; now: Date; set: StopSet; stop: PlannedStop };

async function planLesson({ facts, goal, stop }: StopInput): Promise<StopBlockPlan> {
  const lessonId = stop.lessonId ?? "";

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
    return { lessonId, status: "lessonNotWritten" };
  }

  const item = facts.items.find((candidate) => candidate.key === stop.key);

  return {
    block: {
      canDo: lesson.canDo,
      estimatedMinutes: Math.max(1, lesson.estimatedMinutes || DEFAULT_LESSON_MINUTES),
      kind: "learn",
      lessonId,
      payload: toBlockPayload({
        chapterId: item?.chapterId ?? null,
        planItemId: stop.planItemId,
        planItemKey: stop.key,
        planSkillId: item?.skillId ?? null,
        skillIds: lesson.skills.map((skill) => skill.skillId),
        title: lesson.title,
      }),
    },
    starts: true,
    status: "ready",
  };
}

function getSetLessonIds(set: StopSet): string[] {
  return set.stops.flatMap((stop) =>
    stop.kind === "lesson" && stop.lessonId ? [stop.lessonId] : [],
  );
}

async function planPractice({ facts, goal, now, set }: StopInput): Promise<StopBlockPlan> {
  const practice = await buildSetPractice({
    facts,
    goal,
    now,
    skillIds: await loadLessonSkillIds(getSetLessonIds(set)),
  });

  return practice
    ? {
        block: { ...practice, canDo: null, kind: "practice", lessonId: null },
        starts: true,
        status: "ready",
      }
    : { status: "nothing" };
}

/** The lessons of this set and of the sets before it, back to the last fight. */
async function loadTricksterSkillIds({ goal, set }: Pick<StopInput, "goal" | "set">) {
  const earlier = await prisma.goalSetStop.findMany({
    select: { lessonId: true },
    where: {
      kind: "lesson",
      set: {
        goalId: goal.id,
        kind: "lessons",
        number: { gt: set.number - TRICKSTER_SETS, lt: set.number },
      },
      status: "done",
    },
  });

  return loadLessonSkillIds([
    ...earlier.flatMap((stop) => stop.lessonId ?? []),
    ...getSetLessonIds(set),
  ]);
}

async function planTrickster({ goal, set }: StopInput): Promise<StopBlockPlan> {
  const skillIds = await loadTricksterSkillIds({ goal, set });

  if (skillIds.length === 0) {
    return { status: "nothing" };
  }

  return {
    block: {
      canDo: null,
      estimatedMinutes: getCheckpointMinutes(WEEKLY_TRICKSTER_QUESTIONS),
      kind: "checkpoint",
      lessonId: null,
      payload: toBlockPayload({
        checkpoint: {
          kind: "weekly",
          mock: false,
          passMark: getPassMark(WEEKLY_TRICKSTER_QUESTIONS),
          phase: set.phase,
          rematch: false,
          timeLimitMinutes: null,
          weeklyActivity: "trickster",
        },
        skillIds,
      }),
    },
    starts: true,
    status: "ready",
  };
}

async function planPhaseEvent({ facts, goal, stop }: StopInput): Promise<StopBlockPlan> {
  const boss = facts.items.find((item) => item.key === stop.key && item.kind === "boss");
  const planItemId = stop.planItemId ?? boss?.id ?? null;

  if (!boss || !planItemId) {
    return { status: "nothing" };
  }

  const bosses = facts.items.filter((item) => item.kind === "boss");
  const isCall = goal.kind === "language";

  const [skillIds, last] = await Promise.all([
    isCall ? [] : loadBossSkillIds({ goal, planItemId }),
    findLastCheckpointResult({ planItemId, userId: goal.userId }),
  ]);

  return {
    block: {
      canDo: null,
      estimatedMinutes: isCall
        ? CHECKPOINT_CALL_BLOCK_MINUTES
        : getCheckpointMinutes(CHECKPOINT_QUESTIONS),
      kind: "checkpoint",
      lessonId: null,
      payload: toBlockPayload({
        checkpoint: {
          kind: bosses.at(-1)?.key === boss.key ? "finalBoss" : "boss",
          mock: false,
          passMark: isCall ? 0 : getPassMark(CHECKPOINT_QUESTIONS),
          phase: boss.phase,
          rematch: Boolean(last && !last.passed),
          timeLimitMinutes: null,
        },
        planItemId,
        planItemKey: boss.key,
        skillIds,
        title: boss.title,
      }),
    },
    starts: !isCall,
    status: "ready",
  };
}

async function planMock({ facts, goal }: StopInput): Promise<StopBlockPlan> {
  const paper = await loadMockPaper({ goal, today: facts.today });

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
          phase: null,
          rematch: false,
          timeLimitMinutes: paper.minutes,
          weeklyActivity: "mockExam",
        },
        skillIds: facts.graph.skills.map((skill) => skill.skillId),
      }),
    },
    starts: true,
    status: "ready",
  };
}

async function planTest({ facts, goal, now }: StopInput): Promise<StopBlockPlan> {
  const test = await buildTopicTest({
    facts,
    goal,
    now,
    questions: getTestSize(facts.graph.skills.length).questions,
  });

  return test
    ? {
        block: { ...test, canDo: null, kind: "practice", lessonId: null },
        starts: true,
        status: "ready",
      }
    : { status: "nothing" };
}

async function planEssay({ facts, goal }: StopInput): Promise<StopBlockPlan> {
  const produce = await loadSessionProduce({
    goal,
    onDemand: true,
    planGraph: facts.graph,
    planSettings: facts.settings,
    today: facts.today,
    userId: goal.userId,
  });

  return produce
    ? { block: toProduceBlock(produce), starts: true, status: "ready" }
    : { status: "nothing" };
}

/**
 * The block a stop starts with, built from what's written now. It reads only: nothing is created
 * until the start's transaction saves it.
 */
export function planStopBlock(input: StopInput): Promise<StopBlockPlan> {
  switch (input.stop.kind) {
    case "lesson":
      return planLesson(input);
    case "practice":
      return planPractice(input);
    case "trickster":
      return planTrickster(input);
    case "phaseEvent":
      return planPhaseEvent(input);
    case "mock":
      return planMock(input);
    case "test":
      return planTest(input);
    case "essay":
      return planEssay(input);
    default:
      return input.stop.kind satisfies never;
  }
}

export async function planReviewBlock({
  facts,
  goal,
}: Pick<StopInput, "facts" | "goal">): Promise<StopBlockPlan> {
  const review = await buildDailyReview({
    goal,
    items: facts.items,
    timeZone: facts.timeZone,
    today: facts.today,
  });

  return review
    ? {
        block: {
          canDo: null,
          estimatedMinutes: getReviewMinutes(review.questions),
          kind: "review",
          lessonId: null,
          payload: toReviewPayload(review),
        },
        starts: true,
        status: "ready",
      }
    : { status: "nothing" };
}

/** Where a client opens a stop's block once it's started. */
export function getStopOpening({
  block,
  sessionId,
}: {
  block: Pick<StudySessionBlock, "id" | "kind" | "lessonId" | "payload">;
  sessionId: string;
}): StudyBlockOpening {
  const ids = { blockId: block.id, sessionId };

  if (block.kind === "learn" && block.lessonId) {
    return { ...ids, kind: "lesson", lessonId: block.lessonId };
  }

  if (block.kind === "produce") {
    return { ...ids, kind: "essay" };
  }

  if (block.kind === "checkpoint") {
    return { ...ids, kind: readBlockPayload(block).checkpoint?.mock ? "mock" : "checkpoint" };
  }

  return { ...ids, kind: "session" };
}
