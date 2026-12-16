import "server-only";
import { type Goal, type GoalSetStop, type StudySessionBlock, prisma } from "@zoonk/db";
import { getCheckpointMinutes } from "../../checkpoints/checkpoint-minutes";
import {
  SHORT_TRICKSTER_QUESTIONS,
  getPassMark,
  hasTrickster,
} from "../../checkpoints/checkpoint-rules";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { ensureGoalExamWords } from "../../library/exams/words/ensure-exam-words";
import { type WritingSupplyInput } from "../../library/items/writing-prompt-pool";
import { DEFAULT_LESSON_MINUTES } from "../../plans/path/plan-units";
import { getSkippedSkillIds } from "../../sessions/_utils/review-skills";
import { type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { buildDailyReview, getReviewMinutes, toReviewPayload } from "./daily-review";
import { planEssay } from "./essay-block";
import { planPhaseEvent } from "./event-block";
import { buildLanguagePractice } from "./language-practice";
import { deferredDay, loadMockPaper } from "./long-task-size";
import { type PlannedStop } from "./planned-set";
import { isReturningDue, readReturningKey, toReturningPayload } from "./returning-lesson";
import { type ReadSetBlueprint, type SetFacts } from "./set-facts";
import {
  SET_PRACTICE_QUESTIONS,
  buildSetPractice,
  buildTopicTest,
  loadLessonSkillIds,
} from "./set-practice";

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
  | { input: WritingSupplyInput; status: "essayNotWritten" }
  | { lessonId: string; status: "lessonNotWritten" }
  /** A practice with nothing to ask yet: its stop stays due until its questions are written. */
  | { questions: number; skillIds: string[]; status: "questionsNotWritten" }
  /** The stop has nothing to serve and never will, so it's passed over as if skipped. */
  | { status: "nothing" };

/** The set a stop belongs to, opened or not: what its block is built from. */
export type StopSet = {
  id: string | null;
  number: number;
  phase: number;
  stops: readonly (Pick<PlannedStop, "key" | "kind" | "lessonId"> & {
    status?: GoalSetStop["status"];
  })[];
};

export type StopInput = {
  readBlueprint?: ReadSetBlueprint;
  facts: SetFacts;
  goal: Goal;
  now: Date;
  set: StopSet;
  stop: PlannedStop;
};

async function planLesson({ facts, goal, stop }: StopInput): Promise<StopBlockPlan> {
  const lessonId = stop.lessonId ?? "";
  const returning = readReturningKey(stop.key);

  if (returning && !isReturningDue({ facts, returning })) {
    return { status: "nothing" };
  }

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

    // A lesson that's gone or was withdrawn for its quality has nothing to write: the set moves on.
    return row && row.setAsideAt === null
      ? { lessonId, status: "lessonNotWritten" }
      : { status: "nothing" };
  }

  const item = facts.items.find((candidate) => candidate.key === stop.key);

  return {
    block: {
      canDo: lesson.canDo,
      estimatedMinutes: Math.max(1, lesson.estimatedMinutes || DEFAULT_LESSON_MINUTES),
      kind: "learn",
      lessonId,
      payload: returning
        ? toReturningPayload({ lesson, returning })
        : toBlockPayload({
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

/** The set's lessons the learner studied or already knew: a skipped one taught nothing to ask about. */
function getSetLessonIds(set: StopSet): string[] {
  return set.stops.flatMap((stop) =>
    stop.kind === "lesson" && stop.lessonId && (stop.status === "done" || stop.status === "known")
      ? [stop.lessonId]
      : [],
  );
}

/** What a closing stop asks about: what `lessonIds` taught, or what the set planned when none taught anything. */
async function loadAskedSkillIds({
  facts,
  lessonIds,
  set,
}: Pick<StopInput, "facts" | "set"> & { lessonIds: readonly string[] }): Promise<string[]> {
  const taught = await loadLessonSkillIds(lessonIds);

  const asked =
    taught.length > 0
      ? taught
      : await loadLessonSkillIds(set.stops.flatMap((stop) => stop.lessonId ?? []));

  // A subject removed after its lessons were studied leaves the practice, unless it was all of it.
  const skipped = getSkippedSkillIds(facts);
  const kept = asked.filter((skillId) => !skipped.has(skillId));

  return kept.length > 0 ? kept : asked;
}

const EARLIER_LESSONS = 4;

/**
 * Asks about the lessons the learner studied in the set, else the ones it planned, else the latest
 * ones they studied before it. With none of these, the practice waits for the set's lessons, and
 * goes with them once they're all over.
 */
async function planLanguagePractice({ facts, goal, set }: StopInput): Promise<StopBlockPlan> {
  const planned = set.stops.flatMap((stop) => stop.lessonId ?? []);

  const earlier = facts.items
    .flatMap((item) => (item.lessonId && item.status === "done" ? [item.lessonId] : []))
    .filter((lessonId) => !planned.includes(lessonId))
    .slice(-EARLIER_LESSONS);

  const ask = (lessonIds: readonly string[]) => buildLanguagePractice({ facts, goal, lessonIds });

  const practice =
    (await ask(getSetLessonIds(set))) ?? (await ask(planned)) ?? (await ask(earlier));

  const waits = set.stops.some(
    (stop) => stop.kind === "lesson" && (stop.status ?? "todo") === "todo",
  );

  if (!practice && !waits) {
    return { status: "nothing" };
  }

  return practice
    ? {
        block: { ...practice, canDo: null, kind: "practice", lessonId: null },
        starts: true,
        status: "ready",
      }
    : { questions: SET_PRACTICE_QUESTIONS, skillIds: [], status: "questionsNotWritten" };
}

async function planPractice(input: StopInput): Promise<StopBlockPlan> {
  const { facts, goal, now, readBlueprint, set } = input;

  if (goal.kind === "language") {
    return planLanguagePractice(input);
  }

  const skillIds = await loadAskedSkillIds({ facts, lessonIds: getSetLessonIds(set), set });
  const practice = await buildSetPractice({ facts, goal, now, readBlueprint, skillIds });

  return practice
    ? {
        block: { ...practice, canDo: null, kind: "practice", lessonId: null },
        starts: true,
        status: "ready",
      }
    : { questions: SET_PRACTICE_QUESTIONS, skillIds, status: "questionsNotWritten" };
}

/** The lessons of this set and of the sets before it, back to the last fight. */
async function loadTricksterSkillIds({ facts, goal, set }: StopInput) {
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

  return loadAskedSkillIds({
    facts,
    lessonIds: [...earlier.flatMap((stop) => stop.lessonId ?? []), ...getSetLessonIds(set)],
    set,
  });
}

async function planTrickster(input: StopInput): Promise<StopBlockPlan> {
  const { set } = input;
  const skillIds = await loadTricksterSkillIds(input);

  return {
    block: {
      canDo: null,
      estimatedMinutes: getCheckpointMinutes(SHORT_TRICKSTER_QUESTIONS),
      kind: "checkpoint",
      lessonId: null,
      payload: toBlockPayload({
        checkpoint: {
          kind: "weekly",
          mock: false,
          passMark: getPassMark(SHORT_TRICKSTER_QUESTIONS),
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

async function planMock({ facts, goal, readBlueprint, set }: StopInput): Promise<StopBlockPlan> {
  // The sitting reads the exam's words in the learner's language, as any mock's start does.
  await ensureGoalExamWords(goal);

  const paper = await loadMockPaper({
    day: deferredDay({ facts, number: set.number }),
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

async function planTest({ facts, goal, now, readBlueprint }: StopInput): Promise<StopBlockPlan> {
  const test = await buildTopicTest({ facts, goal, now, readBlueprint });

  return test
    ? {
        block: { ...test, canDo: null, kind: "practice", lessonId: null },
        starts: true,
        status: "ready",
      }
    : { status: "nothing" };
}

/**
 * The block a stop starts with, built from what's written now. It reads only: nothing is created
 * until the start's transaction saves it.
 */
export function planStopBlock(
  input: StopInput & { afterWriting?: boolean },
): Promise<StopBlockPlan> {
  switch (input.stop.kind) {
    case "lesson":
      return planLesson(input);
    case "practice":
      return planPractice(input);
    case "trickster":
      return hasTrickster(input.goal.kind) ? planTrickster(input) : planPractice(input);
    case "phaseEvent":
      return planPhaseEvent(input);
    case "mock":
      return planMock(input);
    case "test":
      return planTest(input);
    case "essay":
      return planEssay({ ...input, afterWriting: input.afterWriting ?? false });
    default:
      return input.stop.kind satisfies never;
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
