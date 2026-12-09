import { type Goal, type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag } from "../../cache/tags";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { appendBlock, ensureDayRecord, loadNewDayMissions } from "../../sets/_utils/day-record";
import { loadSetFacts } from "../../sets/_utils/set-facts";
import { PRACTICE_MINUTES_PER_QUESTION } from "../block-minutes";
import { readBlockPayload } from "../block-payload";
import { QUESTION_CAP } from "../question-cap";
import { type LessonBlockRefusal } from "../start-study-block";
import { buildExtraLessons, buildExtraPractice } from "./extra-blocks";
import { type StudyBlockView, toStudyBlockView } from "./session-view";
import { StudyBlockStartUnchangedError, startBlockInTransaction } from "./start-block-transaction";
import { type StudySessionRow } from "./study-session-access";

export type TargetedPracticeResult =
  /** The block is started: the learner goes straight into it. */
  | { block: StudyBlockView; sessionId: string; status: "ready" }
  | { refusal: LessonBlockRefusal; status: "lessonRefused" }
  | { status: "nothingToPractice" };

/** Repeated taps reuse an unfinished block; planItemIds supply the next lesson only when no practice remains. */
export type PracticeTarget = {
  planItemIds: string[] | null;
  skillIds: string[];
  title: string | null;
} & ({ areaId: string; refresh: false } | { areaId: null; refresh: true });

type Started = { block: StudySessionBlock; record: StudySessionRow };

function isUnfinished(block: StudySessionRow["blocks"][number]) {
  return block.status === "pending" || block.status === "active";
}

/** The day's unfinished block on the same target, or for a refresh, any that already asks those skills. */
function findUnfinishedBlock({
  record,
  target,
}: {
  record: StudySessionRow;
  target: PracticeTarget;
}) {
  const wanted = new Set(target.skillIds);

  return record.blocks.find((block) => {
    if (!isUnfinished(block)) {
      return false;
    }

    const payload = readBlockPayload(block);

    if (payload.extra && payload.areaId === target.areaId && payload.refresh === target.refresh) {
      return true;
    }

    const asked = [...payload.skillIds, ...payload.capsules.flatMap((capsule) => capsule.skillIds)];
    return target.refresh && asked.some((skillId) => wanted.has(skillId));
  });
}

/** Ten questions at most, like every practice; a lesson of the area when it has none to ask yet. */
async function planBlock({
  record,
  target,
  tx,
  userId,
}: {
  record: StudySessionRow;
  target: PracticeTarget;
  tx: TransactionClient;
  userId: string;
}) {
  const { areaId, planItemIds, refresh, skillIds, title } = target;

  const practice = await buildExtraPractice({
    areaId,
    minutes: QUESTION_CAP * PRACTICE_MINUTES_PER_QUESTION,
    refresh,
    session: record,
    skillIds,
    title,
    tx,
    userId,
  });

  if (practice || !planItemIds) {
    return practice;
  }

  const [lesson] = await buildExtraLessons({ areaId, planItemIds, session: record, tx });
  return lesson ?? null;
}

async function startInDay({
  goal,
  missions,
  target,
  timeZone,
  today,
  tx,
}: {
  goal: Goal;
  missions: Awaited<ReturnType<typeof loadNewDayMissions>>;
  target: PracticeTarget;
  timeZone: string;
  today: Date;
  tx: TransactionClient;
}): Promise<Started | null> {
  const day = await ensureDayRecord(tx, { goal, missions, today });
  const reused = findUnfinishedBlock({ record: day, target });
  const planned = reused ? null : await planBlock({ record: day, target, tx, userId: goal.userId });

  if (!reused && !planned) {
    return null;
  }

  const record = planned ? await appendBlock(tx, { block: planned, record: day }) : day;
  const block = reused ?? record.blocks.at(-1);

  if (!block) {
    return null;
  }

  // A block whose clock is running is the one the learner is in: the tap goes on with it.
  if (block.status === "active" && readBlockPayload(block).timing?.activeAt) {
    return { block, record };
  }

  const started = await startBlockInTransaction({
    blockId: block.id,
    input: { timeZone },
    session: record,
    snapshot: null,
    timeZone,
    tx,
    userId: goal.userId,
  });

  if (started.status !== "ready") {
    throw new StudyBlockStartUnchangedError({ status: "notFound" });
  }

  const current = await tx.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });
  return { block: current, record };
}

function toResult({ block, record }: Started): TargetedPracticeResult {
  return {
    block: toStudyBlockView({
      answeredItemIds: new Set(),
      block,
      blocks: record.blocks.map((row) => (row.id === block.id ? block : row)),
      goalKind: record.goal?.kind ?? null,
    }),
    sessionId: record.id,
    status: "ready",
  };
}

/**
 * Starts a practice on the target in the goal's record of today, outside its set: the block is
 * created and started in one write, so the learner goes straight into it. Taps one after another,
 * or at once, go on with the same unfinished block.
 */
export async function addTargetedPracticeBlock({
  goal,
  target,
  timeZone: requestTimeZone,
  userId,
}: {
  goal: Goal;
  target: PracticeTarget;
  timeZone?: string;
  userId: string;
}): Promise<TargetedPracticeResult> {
  const now = new Date();
  const facts = await loadSetFacts({ goal, now, timeZone: requestTimeZone });

  if (!facts) {
    return { status: "nothingToPractice" };
  }

  const missions = await loadNewDayMissions({ facts, goal, now });

  const { data: started, error } = await safeAsync(() =>
    writeLearnerChange({ lockPlanIds: [facts.planId], userId }, (tx) =>
      startInDay({ goal, missions, target, timeZone: facts.timeZone, today: facts.today, tx }),
    ),
  );

  if (error instanceof StudyBlockStartUnchangedError) {
    const refusal = error.result;

    return refusal.status === "lessonRefused" ? refusal : { status: "nothingToPractice" };
  }

  if (error) {
    throw error;
  }

  if (!started) {
    return { status: "nothingToPractice" };
  }

  revalidateCacheTags([getGoalsCacheTag(userId), getAllowanceCacheTag(userId)]);
  return toResult(started);
}
