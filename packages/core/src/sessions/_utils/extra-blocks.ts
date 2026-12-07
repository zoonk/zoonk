import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { isNetScored } from "../../checkpoints/weekly-challenge-rules";
import { loadListeningSkillIds } from "../../exams/listening/listening-skills";
import { loadGoalSkillIds } from "../../learner/_utils/goal-skill-graph";
import { markLearnerChanged, markPlansChanged } from "../../learner/_utils/mark-learner-changed";
import { getPracticePicks } from "../../library/exams/practice-picks";
import { practicesShortAnswers } from "../../library/exams/short-answers";
import { getGoalField } from "../../library/items/item-field";
import { getSkillAreaShares } from "../../plans/_utils/exam-subject-shares";
import { LEARN_KINDS } from "../../plans/planner/plan-item-rules";
import { parsePlanGraph, parsePlanSettings } from "../../plans/planner/plan-state";
import { PRACTICE_MINUTES_PER_QUESTION, toMinutes } from "../block-minutes";
import {
  getBlockItemIds,
  isLearnerSkipped,
  readBlockPayload,
  toBlockPayload,
} from "../block-payload";
import { type ExtraTime, type UpNextDay, isScheduledMock, listsUpNext } from "../extra-time";
import { type StudyMapRef } from "../map-review-contract";
import { type PlannedBlock } from "../session-builder";
import { type DayBlockInput } from "./day-block-view";
import { loadExamStructure } from "./exam-structure";
import { hasRoomForMapReview, loadExtraReviewMaps } from "./extra-review-maps";
import { loadPlanLessons } from "./load-plan-lessons";
import { loadPracticeItems } from "./load-practice";
import { buildMapReviewBlock } from "./map-review-block";
import { getPlanTopics, getPracticeLabels } from "./practice-blocks";
import { lockSessionQueue } from "./session-queue-lock";
import { type StudySessionRow } from "./study-session-access";

type ExtraDay = Pick<StudySessionRow, "endedAt" | "goal" | "goalId"> & {
  blocks: readonly DayBlockInput[];
};

async function loadPracticePlan(goalId: string | null, tx: TransactionClient) {
  const plan = goalId
    ? await tx.plan.findUnique({ select: { graph: true, settings: true }, where: { goalId } })
    : null;

  return {
    difficultyBias: parsePlanSettings(plan?.settings).difficultyBias,
    graph: parsePlanGraph(plan?.graph),
  };
}

/** Null without an askable question; never reuses questions already asked by the session. */
export async function buildExtraPractice({
  areaId = null,
  includeUnstudied,
  minutes,
  refresh = false,
  session,
  skillIds,
  title = null,
  tx = prisma,
  userId,
}: {
  areaId?: string | null;
  includeUnstudied?: boolean;
  minutes: number;
  /** Content's "Review" of the goal's fading and due skills. */
  refresh?: boolean;
  session: Pick<ExtraDay, "goal" | "goalId"> & {
    blocks: readonly Pick<DayBlockInput, "payload">[];
  };
  skillIds: string[];
  title?: string | null;
  tx?: TransactionClient;
  userId: string;
}): Promise<PlannedBlock | null> {
  const used = new Set(session.blocks.flatMap((block) => getBlockItemIds(readBlockPayload(block))));

  const [{ difficultyBias, graph }, structure, listeningSkillIds] = await readDatabaseFacts(
    tx,
    () => loadPracticePlan(session.goalId, tx),
    () => (session.goal ? loadExamStructure(session.goal, { tx }) : null),
    () => (session.goalId ? loadListeningSkillIds(session.goalId, tx) : new Set<string>()),
  );

  const items = await loadPracticeItems({
    difficultyBias,
    examBlueprintId: session.goal?.examBlueprintId ?? null,
    excludeItemIds: used,
    field: getGoalField(session.goal?.details),
    includeUnstudied,
    listeningSkillIds,
    maxMinutes: minutes,
    now: new Date(),
    picks: getPracticePicks({ goal: session.goal, structure }),
    skillAreaShares: getSkillAreaShares({ graph, structure }),
    skillIds,
    tx,
    typed: session.goal ? practicesShortAnswers({ goal: session.goal, structure }) : false,
    userId,
  });

  if (items.length === 0) {
    return null;
  }

  return {
    canDo: null,
    estimatedMinutes: toMinutes(items.length * PRACTICE_MINUTES_PER_QUESTION),
    kind: "practice",
    lessonId: null,
    payload: toBlockPayload({
      areaId,
      extra: true,
      itemIds: items.map((item) => item.itemId),
      netScored: isNetScored(structure),
      refresh,
      skillIds: [...new Set(items.map((item) => item.skillId))],
      title,
      ...getPracticeLabels({ items, topics: getPlanTopics({ goal: session.goal, graph }) }),
    }),
  };
}

const EXTRA_LESSON_WINDOW = 6;

export type ExtraBlocks = [PlannedBlock, ...PlannedBlock[]];

function getHeldToday(session: ExtraDay): Set<string> {
  return new Set(
    session.blocks.flatMap((block) =>
      block.status === "completed" || (!session.endedAt && isLearnerSkipped(block))
        ? [block.lessonId, readBlockPayload(block).planItemId].filter((id) => id !== null)
        : [],
    ),
  );
}

export async function buildExtraLessons({
  areaId = null,
  minutes = 0,
  lessonLimit,
  planItemIds,
  session,
  tx = prisma,
}: {
  areaId?: string | null;
  minutes?: number;
  lessonLimit?: number;
  planItemIds?: readonly string[];
  session: ExtraDay;
  tx?: TransactionClient;
}): Promise<PlannedBlock[]> {
  const { goalId } = session;

  if (!goalId) {
    return [];
  }

  const held = getHeldToday(session);

  const [items, plan] = await readDatabaseFacts(
    tx,
    () =>
      tx.planItem.findMany({
        orderBy: { position: "asc" },
        take: EXTRA_LESSON_WINDOW + held.size,
        where: {
          kind: { in: [...LEARN_KINDS] },
          plan: { goalId },
          status: "todo",
          ...(planItemIds && { id: { in: [...planItemIds] } }),
        },
      }),
    () => tx.plan.findUnique({ select: { settings: true }, where: { goalId } }),
  );

  const lessons = await loadPlanLessons({
    client: tx,
    items: items.filter(
      (item) => !held.has(item.id) && (!item.lessonId || !held.has(item.lessonId)),
    ),
    paceFactor: parsePlanSettings(plan?.settings).pace?.factor,
  });

  const unique = lessons.filter(
    (lesson, index) =>
      !lesson.lessonId ||
      lessons.findIndex((other) => other.lessonId === lesson.lessonId) === index,
  );

  const fitting =
    lessonLimit === undefined
      ? unique.filter(
          (_lesson, index) =>
            index === 0 ||
            unique.slice(0, index).reduce((sum, earlier) => sum + earlier.minutes, 0) < minutes,
        )
      : unique.slice(0, lessonLimit);

  return fitting.map((lesson) => ({
    canDo: lesson.canDo,
    estimatedMinutes: Math.max(1, Math.round(lesson.minutes)),
    kind: "learn",
    lessonId: lesson.lessonId,
    payload: toBlockPayload({
      areaId,
      chapterId: lesson.chapterId,
      extra: true,
      planItemId: lesson.planItemId,
      planSkillId: lesson.planSkillId,
      skillIds: lesson.skillIds,
      title: lesson.title,
    }),
  }));
}

export async function planExtraBlocks({
  minutes,
  readSkillIds,
  preview = false,
  reviewMaps,
  session,
  tx,
  userId,
}: {
  minutes: number;
  readSkillIds: () => Promise<string[]>;
  preview?: boolean;
  reviewMaps: StudyMapRef[];
  session: ExtraDay & Pick<StudySessionRow, "localDate">;
  tx?: TransactionClient;
  userId: string;
}): Promise<ExtraBlocks | null> {
  if (reviewMaps.length > 0 && hasRoomForMapReview(session)) {
    return [buildMapReviewBlock({ extra: true, maps: reviewMaps, minutes })];
  }

  const mockDay = session.blocks.some(isScheduledMock);
  const mockLessonLimit = preview ? 3 : 1;
  const lessonLimit = mockDay ? mockLessonLimit : undefined;
  const [lesson, ...lessons] = await buildExtraLessons({ lessonLimit, minutes, session, tx });

  if (lesson) {
    return [lesson, ...lessons];
  }

  const practice = await buildExtraPractice({
    minutes,
    session,
    skillIds: await readSkillIds(),
    tx,
    userId,
  });

  return practice ? [practice] : null;
}

/** Offer more time only after checking it has actual work to add; expose those lessons before the tap. */
export async function withExtraStudyCheck({
  day,
  readSkillIds,
  session,
  showsMapReview,
  timeZone,
  userId,
}: {
  day: UpNextDay & { extraTime: ExtraTime };
  /** A GET passes its request-cached goal plan; without it, the skills are read fresh. */
  readSkillIds?: () => Promise<string[]>;
  session: ExtraDay & Pick<StudySessionRow, "localDate">;
  showsMapReview?: boolean;
  timeZone: string;
  userId: string;
}): Promise<ExtraTime> {
  const { extraTime } = day;

  if (!extraTime.available) {
    return extraTime;
  }

  const { goalId } = session;

  const planned = await planExtraBlocks({
    minutes: extraTime.minutes,
    preview: true,
    readSkillIds: readSkillIds ?? (async () => (goalId ? loadGoalSkillIds(goalId) : [])),
    reviewMaps: showsMapReview
      ? await loadExtraReviewMaps({ preview: true, session, timeZone })
      : [],
    session,
    userId,
  });

  if (!planned) {
    return { available: false, lessons: [], maps: null, minutes: 0, reason: "nothingToStudy" };
  }

  const [first] = planned;

  if (first.payload.maps) {
    return { ...extraTime, maps: first.payload.maps.length, minutes: first.estimatedMinutes };
  }

  const lessons = listsUpNext(day)
    ? planned.flatMap((block) =>
        block.kind === "learn"
          ? [{ minutes: block.estimatedMinutes, title: block.payload.title ?? "" }]
          : [],
      )
    : [];

  return { ...extraTime, lessons };
}

/** Keeps the queue locked through checks and append; the callback receives session state read under that lock. */
export async function withSessionAppendLock<TResult>({
  plan,
  run,
  session,
}: {
  /** A queue-only edit changes its own plan, never the learner model of their other goals. */
  plan?: { id: string; write: boolean };
  run: (locked: { session: StudySessionRow; transaction: TransactionClient }) => Promise<TResult>;
  session: StudySessionRow;
}): Promise<TResult> {
  return prisma.$transaction(async (transaction) => {
    if (plan?.write) {
      await markPlansChanged(transaction, { planIds: [plan.id] });
    } else {
      await markLearnerChanged(transaction, {
        lockPlanIds: plan ? [plan.id] : [],
        userId: session.userId,
      });
    }

    const locked = await lockSessionQueue({ sessionId: session.id, tx: transaction });

    if (!locked) {
      throw new Error("The study session no longer exists.");
    }

    return run({ session: locked, transaction });
  });
}
