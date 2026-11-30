import { type StudyFreshStart, type StudySessionBlock } from "@zoonk/db";
import { type ChallengeReachItem } from "../checkpoints/_utils/challenge-reach";
import {
  type PlannedProduce,
  getProduceMinutes,
  toProduceBlock,
} from "../exams/essays/produce-block";
import { MINUTES_PER_REVIEW, REVIEW_SHARE_OF_DAY } from "../learner/review-load";
import { type AskedRedos, getAskedRedoBlocks } from "./_utils/asked-redo-blocks";
import { listDayStretch, placePutOffChallenges } from "./_utils/day-stretch";
import { fillRemainingLessonTime, getWritingMinutes } from "./_utils/fill-session-time";
import { reserveMapReview } from "./_utils/map-review-block";
import { fundSessionChallenges } from "./_utils/phase-challenge-day";
import { buildCheckpointBlock, buildMockDay } from "./_utils/planned-checkpoint-block";
import { type PracticeTopic, buildPracticeBlocks } from "./_utils/practice-blocks";
import { type RemedialWork, fundRemedialBlocks } from "./_utils/remedial-blocks";
import {
  getLessonMinutes,
  getNewLessons,
  getPracticeMinutes,
  reserveCourseOpeningLesson,
  takeLessons,
  toLessonBlock,
} from "./_utils/session-lessons";
import { type PlannedTime } from "./_utils/unwritten-time";
import { MIN_BLOCK_MINUTES, PRACTICE_MINUTES_PER_QUESTION, toMinutes } from "./block-minutes";
import {
  type BlockCapsule,
  type BlockCheckpoint,
  type BlockPayload,
  toBlockPayload,
} from "./block-payload";
import { takeReviewCapsules } from "./capsules";
import { getSessionDayMinutes } from "./fresh-start";
import { countFullReviewQuestions } from "./full-review";
import { type StudyMapRef } from "./map-review-contract";

/** Fresh starts reduce review backlog rather than carrying missed reviews into the new day. */
const FRESH_START_REVIEW_FACTOR = 0.5;

export type PlannedLesson = {
  drill?: PlannedProduce;
  canDo: string | null;
  chapterId: string | null;
  lessonId: string | null;
  minutes: number;
  planItemId: string | null;
  planItemKey?: string | null;
  /** The plan item's skill: the subject the lesson block is labeled with. */
  planSkillId: string | null;
  skillIds: string[];
  title: string;
};

export type PlannedCheckpoint = BlockCheckpoint & {
  afterLessons?: boolean;
  itemIds: string[];
  minutes: number;
  planItemId: string | null;
  planItemKey?: string | null;
  skillIds: string[];
  title: string;
  reinforcement?: PlannedLesson[];
};

/** Supply weakest skills first and contiguous stimulus sets; sets must be asked whole. */
export type PracticeItem = {
  singleCourseReview?: boolean;
  itemId: string;
  setId?: string;
  skillId: string;
};

export type SessionBuildInput = {
  /** On a shortened review day the lesson inputs contain only the optional study allocated to that day. */
  allowsReviewLessons?: boolean;
  askedRedos?: AskedRedos;
  /** Today's due capsules, most urgent first, with their questions picked. */
  capsules: BlockCapsule[];
  /** Earlier phases first; a day may carry more than one challenge. */
  checkpoints: PlannedCheckpoint[];
  planItems?: readonly ChallengeReachItem[];
  /** Whether the learner started each phase challenge of their last session (`getSessionChallenges`). */
  lastSessionChallenges?: ReadonlyMap<string, boolean>;
  dailyMinutes: number;

  /** First-week placement opens before capsules. */
  placementItemIds: string[];
  placementRecheckItemIds?: string[];
  freshStart: StudyFreshStart | null;
  lessons: PlannedLesson[];
  fillLessons?: PlannedLesson[];
  maps?: StudyMapRef[];
  mockReplacesDay?: boolean;
  /** An exam where a wrong answer cancels a right one: mixed practice is scored net. */
  netScored: boolean;
  practice: PracticeItem[];
  produces: readonly PlannedProduce[];
  practiceShare: number;
  /** Replaces an unavailable mock with practice across every goal skill; null on other days. */
  fullReviewSkillIds?: readonly string[] | null;
  /** The scheduled practice that uses the rest of a review day. */
  reviewPlanItemId: string | null;
  courseOpeningLessonId?: string | null;
  remedial?: RemedialWork;
  /** A selected review is identified before Open assigns its persisted row ID. */
  reviewPlanItemKey?: string | null;
  /** Reviews weak studied topics when nothing is due and no other work remains. */
  weakestReview?: boolean;
  /** Today's time for each lesson someone is still writing, at its place in the plan: it holds what the lessons before it leave, and practice and review leave that free so it fits once written. */
  unwritten?: readonly PlannedTime[];
  /** Each practice topic's name and area as the plan shows them (`getPlanTopics`). */
  topics: ReadonlyMap<string, PracticeTopic>;
  /** Minutes held by preserved blocks; rebuilding fills only the remaining time. */
  usedMinutes?: number;
  /** Preserve practice's share of the original whole day, rather than its share of the remaining time. */
  openedPractice?: { dayMinutes: number; minutes: number };
};

export type PlannedBlock = Pick<StudySessionBlock, "canDo" | "kind" | "lessonId"> & {
  estimatedMinutes: number;
  payload: BlockPayload;
};

export function buildReviewBlock({
  capsules,
  input,
}: {
  capsules: readonly BlockCapsule[];
  input: Partial<Pick<SessionBuildInput, "maps" | "reviewPlanItemId" | "reviewPlanItemKey">> &
    Pick<SessionBuildInput, "placementItemIds" | "placementRecheckItemIds" | "weakestReview">;
}): PlannedBlock | null {
  const { placementItemIds, placementRecheckItemIds, weakestReview = false } = input;

  const questions =
    placementItemIds.length + capsules.reduce((sum, capsule) => sum + capsule.itemIds.length, 0);

  if (questions === 0) {
    return null;
  }

  return {
    canDo: null,
    estimatedMinutes: toMinutes(questions * MINUTES_PER_REVIEW),
    kind: "review",
    lessonId: null,
    payload: toBlockPayload({
      capsules: [...capsules],
      placementItemIds: [...placementItemIds],
      ...(placementRecheckItemIds && { placementRecheckItemIds }),
      ...(input.maps?.length && {
        planItemId: input.reviewPlanItemId,
        planItemKey: input.reviewPlanItemKey,
      }),
      skillIds: capsules.flatMap((capsule) => capsule.skillIds),
      weakest: weakestReview,
    }),
  };
}

/** Review-only days use remaining time rather than a fixed share; weakest-topic reviews stay brief. */
function fillReview({
  blocks,
  budget,
  input,
  writingMinutes,
}: {
  blocks: readonly PlannedBlock[];
  budget: number;
  input: SessionBuildInput;
  writingMinutes: number;
}): PlannedBlock[] {
  const others = blocks.filter((block) => block.kind !== "review");

  const left =
    budget - writingMinutes - others.reduce((sum, block) => sum + block.estimatedMinutes, 0);

  const fillsDay =
    !input.weakestReview &&
    !others.some((block) => block.kind === "learn" || block.payload.itemIds.length > 0);

  const review =
    fillsDay &&
    buildReviewBlock({
      capsules: takeReviewCapsules({
        capsules: input.capsules,
        room: Math.floor(left / MINUTES_PER_REVIEW) - input.placementItemIds.length,
      }),
      input,
    });

  return blocks.map((block) => (review && block.kind === "review" ? review : block));
}

/** Full reviews cover every skill and welcome-back days otherwise stay lighter. */
export function buildSessionBlocks(day: SessionBuildInput): {
  blocks: PlannedBlock[];
  plannedMinutes: number;
  remedialGeneration?: ReturnType<typeof fundRemedialBlocks>["remedialGeneration"];
} {
  const opening = reserveMapReview(day) ?? reserveCourseOpeningLesson(day);

  if (!opening) {
    return buildDayBlocks(day);
  }

  const { block, remaining } = opening;
  const rest = buildDayBlocks(remaining);

  return {
    ...rest,
    blocks: [block, ...rest.blocks],
    plannedMinutes: block.estimatedMinutes + rest.plannedMinutes,
  };
}

function buildDayBlocks(day: SessionBuildInput) {
  const input = {
    ...day,
    checkpoints: placePutOffChallenges({
      checkpoints: day.checkpoints,
      hasLessons: day.lessons.length + (day.fillLessons?.length ?? 0) > 0,
      lastSession: day.lastSessionChallenges,
    }),
  };

  const available = Math.max(0, getSessionDayMinutes(input) - (input.usedMinutes ?? 0));
  const redos = getAskedRedoBlocks({ input, minutes: available });

  const redoMinutes = redos.reduce((sum, redo) => sum + redo.estimatedMinutes, 0);
  const dayBudget = Math.max(0, available - redoMinutes);

  if (dayBudget < MIN_BLOCK_MINUTES && (redos.length === 0 || input.produces.length === 0)) {
    return { blocks: [...redos], plannedMinutes: redoMinutes };
  }

  if (input.mockReplacesDay) {
    return buildMockDay(input.checkpoints);
  }

  const rest = buildMixedDay(input, dayBudget);

  return redos.length > 0
    ? {
        ...rest,
        blocks: [...redos, ...rest.blocks],
        plannedMinutes: redoMinutes + rest.plannedMinutes,
      }
    : rest;
}

function buildMixedDay(input: SessionBuildInput, dayBudget: number) {
  const produceMinutes = getProduceMinutes(input.produces);
  const budget = dayBudget - produceMinutes;

  if (budget < MIN_BLOCK_MINUTES) {
    return { blocks: input.produces.map(toProduceBlock), plannedMinutes: produceMinutes };
  }

  const reviewFactor = input.freshStart ? FRESH_START_REVIEW_FACTOR : 1;

  const { available, calendar, checkpoints, leading, planItems } = fundSessionChallenges(
    input,
    budget,
  );

  if (leading[0] && leading[0].minutes > budget) {
    return {
      blocks:
        produceMinutes > 0
          ? input.produces.map(toProduceBlock)
          : [buildCheckpointBlock(leading[0])],
      plannedMinutes: produceMinutes || Math.ceil(leading[0].minutes),
    };
  }

  const checkpointMinutes = checkpoints.reduce((total, entry) => total + entry.minutes, 0);

  // Checkpoint funding takes priority over the review share.
  const reviewInput = {
    ...input,
    placementItemIds: input.placementItemIds.slice(
      0,
      Math.max(0, Math.floor((budget - checkpointMinutes) / MINUTES_PER_REVIEW)),
    ),
  };

  const capsules = takeReviewCapsules({
    capsules: input.capsules,
    maxQuestions: Math.floor((budget * REVIEW_SHARE_OF_DAY * reviewFactor) / MINUTES_PER_REVIEW),
    room:
      Math.floor((budget - checkpointMinutes) / MINUTES_PER_REVIEW) -
      reviewInput.placementItemIds.length,
  });

  const review = buildReviewBlock({ capsules, input: reviewInput });

  const base = (review?.estimatedMinutes ?? 0) + checkpointMinutes;

  const open = Math.max(0, budget - base);

  const fullReviewMinutes =
    countFullReviewQuestions({
      fullReviewSkillIds: input.fullReviewSkillIds,
      practice: input.practice,
      reviewedSkillIds: review?.payload.skillIds ?? [],
    }) * PRACTICE_MINUTES_PER_QUESTION;

  const remaining = Math.max(open, fullReviewMinutes);

  const reinforcement = takeLessons({
    budget: remaining,
    lessons: leading.flatMap((checkpoint) => checkpoint.reinforcement ?? []),
    overflow: false,
  });

  const lessonRoom = remaining - getLessonMinutes(reinforcement);
  const writingMinutes = getWritingMinutes({ input, room: lessonRoom });
  const leadingMinutes = leading.reduce((sum, checkpoint) => sum + checkpoint.minutes, 0);

  const learnBudget = lessonRoom - getPracticeMinutes({ budget, input, remaining, writingMinutes });

  const stretch = listDayStretch({
    budget: learnBudget + leadingMinutes,
    checkpoints: available,
    items: planItems,
    leading,
    lessons: getNewLessons(input),
    overflow: !input.usedMinutes,
  });

  const lessons = stretch.flatMap((entry) => (entry.kind === "lesson" ? [entry.lesson] : []));

  const stretchMinutes = stretch.reduce(
    (sum, entry) =>
      sum + (entry.kind === "lesson" ? entry.lesson.minutes : entry.checkpoint.minutes),
    0,
  );

  const learnMinutes = getLessonMinutes(reinforcement) + stretchMinutes - leadingMinutes;

  const built = [
    review,
    ...reinforcement.map((lesson) => toLessonBlock(lesson, true)),
    ...stretch.map((entry) =>
      entry.kind === "lesson"
        ? toLessonBlock(entry.lesson, false)
        : buildCheckpointBlock(entry.checkpoint),
    ),
    ...buildPracticeBlocks({
      fullReviewSkillIds: input.fullReviewSkillIds,
      minutes: Math.max(0, remaining - learnMinutes - writingMinutes),
      netScored: input.netScored,
      planItemId: input.reviewPlanItemId,
      planItemKey: input.reviewPlanItemKey,
      practice: input.practice,
      reviewedSkillIds: review?.payload.skillIds ?? [],
      topics: input.topics,
    }),
    ...input.produces.map(toProduceBlock),
    ...calendar.map((checkpoint) => buildCheckpointBlock(checkpoint)),
  ].filter((block) => block !== null);

  const filled = fillRemainingLessonTime({
    available,
    blocks: fillReview({ blocks: built, budget: dayBudget, input: reviewInput, writingMinutes }),
    budget: dayBudget,
    checkpointMinutes,
    input,
    leading,
    learnBudget,
    lessons,
    produceMinutes,
    writingMinutes,
  });

  return fundRemedialBlocks({ ...filled, budget: dayBudget, input, writingMinutes });
}
