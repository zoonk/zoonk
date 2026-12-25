import { type Goal, type StudySessionBlock, type TransactionClient, foundRow } from "@zoonk/db";
import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag } from "../../cache/tags";
import { loadListeningSkillIds } from "../../exams/listening/listening-skills";
import { isNetScored } from "../../exams/scoring/mock-scoring";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getPracticePicks } from "../../library/exams/practice-picks";
import { practicesShortAnswers } from "../../library/exams/short-answers";
import { getGoalField } from "../../library/items/item-field";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import { getSkillAreaShares } from "../../plans/_utils/exam-subject-shares";
import { parsePlanGraph, parsePlanSettings } from "../../plans/path/plan-state";
import { appendBlock, ensureDayRecord, loadNewDayMissions } from "../../stops/_utils/day-record";
import { loadPathFacts } from "../../stops/_utils/path-facts";
import { type StopBlockData } from "../../stops/_utils/stop-block-plan";
import { PRACTICE_MINUTES_PER_QUESTION, toMinutes } from "../block-minutes";
import { getBlockItemIds, readBlockPayload, toBlockPayload } from "../block-payload";
import { QUESTION_CAP } from "../question-cap";
import { type LessonBlockRefusal } from "../start-study-block";
import { loadExamStructure } from "./exam-structure";
import { loadPracticeItems } from "./load-practice";
import { type PlayPractice, planPlayPractice } from "./play-practice";
import { getPlanTopics, getPracticeLabels } from "./practice-blocks";
import { takePracticeQuestions } from "./practice-sets";
import { type StudyBlockView, toStudyBlockView } from "./session-view";
import { StudyBlockStartUnchangedError, startBlockInTransaction } from "./start-block-transaction";
import { type StudySessionRow } from "./study-session-access";
import { findTargetLesson } from "./target-lesson";

async function loadPracticePlan(goalId: string | null, tx: TransactionClient) {
  const plan = goalId
    ? await tx.query.plans.findFirst({
        columns: { graph: true, settings: true },
        where: { goalId },
      })
    : null;

  return {
    difficultyBias: parsePlanSettings(plan?.settings).difficultyBias,
    graph: parsePlanGraph(plan?.graph),
  };
}

/** Null without an askable question; never reuses questions already asked by the session. */
async function buildTargetedPractice({
  areaId = null,
  refresh = false,
  session,
  skillIds,
  title = null,
  tx,
  userId,
}: {
  areaId?: string | null;
  /** Content's "Review" of the goal's fading and due skills. */
  refresh?: boolean;
  session: Pick<StudySessionRow, "goal" | "goalId"> & {
    blocks: readonly Pick<StudySessionBlock, "payload" | "status">[];
  };
  skillIds: string[];
  title?: string | null;
  tx: TransactionClient;
  userId: string;
}): Promise<StopBlockData | null> {
  const used = new Set(
    session.blocks
      .filter((block) => block.status !== "skipped")
      .flatMap((block) => getBlockItemIds(readBlockPayload(block))),
  );

  const [{ difficultyBias, graph }, structure, listeningSkillIds] = await readDatabaseFacts(
    tx,
    () => loadPracticePlan(session.goalId, tx),
    () => (session.goal ? loadExamStructure(session.goal, { tx }) : null),
    () => (session.goalId ? loadListeningSkillIds(session.goalId, tx) : new Set<string>()),
  );

  const candidates = await loadPracticeItems({
    bank: await loadQuestionBank({ goal: session.goal, graph, tx }),
    difficultyBias,
    examBlueprintId: session.goal?.examBlueprintId ?? null,
    excludeItemIds: used,
    field: getGoalField(session.goal?.details),
    listeningSkillIds,
    maxMinutes: QUESTION_CAP * PRACTICE_MINUTES_PER_QUESTION,
    now: new Date(),
    picks: getPracticePicks({ goal: session.goal, structure }),
    skillAreaShares: getSkillAreaShares({ graph, structure }),
    skillIds,
    tx,
    typed: session.goal ? practicesShortAnswers({ goal: session.goal, structure }) : false,
    userId,
  });

  const items = takePracticeQuestions({ practice: candidates, room: QUESTION_CAP });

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
      itemIds: items.map((item) => item.itemId),
      netScored: isNetScored(structure),
      refresh,
      skillIds: [...new Set(items.map((item) => item.skillId))],
      title,
      ...getPracticeLabels({ items, topics: getPlanTopics({ goal: session.goal, graph }) }),
    }),
  };
}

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
  return block.status === "active";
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

    if (
      (payload.areaId !== null || payload.refresh) &&
      payload.areaId === target.areaId &&
      payload.refresh === target.refresh
    ) {
      return true;
    }

    const asked = [...payload.skillIds, ...payload.capsules.flatMap((capsule) => capsule.skillIds)];
    return target.refresh && asked.some((skillId) => wanted.has(skillId));
  });
}

/** Ten questions at most, like every practice; a lesson of the area when it has none to ask yet. */
async function planBlock({
  play,
  record,
  target,
  tx,
  userId,
}: {
  play: PlayPractice | null;
  record: StudySessionRow;
  target: PracticeTarget;
  tx: TransactionClient;
  userId: string;
}) {
  const { areaId, planItemIds, refresh, skillIds, title } = target;

  const practice = play
    ? play.block
    : await buildTargetedPractice({
        areaId,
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

  return findTargetLesson({ areaId, planItemIds, record, tx });
}

async function startInDay({
  goal,
  missions,
  play,
  target,
  timeZone,
  today,
  tx,
}: {
  goal: Goal;
  missions: Awaited<ReturnType<typeof loadNewDayMissions>>;
  play: PlayPractice | null;
  target: PracticeTarget;
  timeZone: string;
  today: Date;
  tx: TransactionClient;
}): Promise<Started | null> {
  const day = await ensureDayRecord(tx, { goal, missions, today });
  const reused = findUnfinishedBlock({ record: day, target });

  const planned = reused
    ? null
    : await planBlock({ play, record: day, target, tx, userId: goal.userId });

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
    timeZone,
    tx,
    userId: goal.userId,
  });

  if (started.status !== "ready") {
    throw new StudyBlockStartUnchangedError({ status: "notFound" });
  }

  const current = foundRow(
    await tx.query.studySessionBlocks.findFirst({ where: { id: block.id } }),
  );

  return { block: current, record };
}

function toResult({ block, record }: Started): TargetedPracticeResult {
  return {
    block: toStudyBlockView({
      answeredItemIds: new Set(),
      block,
      goalKind: record.goal?.kind ?? null,
    }),
    sessionId: record.id,
    status: "ready",
  };
}

/**
 * Starts a practice on the target in the goal's record of today, outside its path: the block is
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
  const facts = await loadPathFacts({ goal, now, timeZone: requestTimeZone });

  if (!facts) {
    return { status: "nothingToPractice" };
  }

  const [missions, play] = await Promise.all([
    loadNewDayMissions({ facts, goal, now }),
    planPlayPractice({ facts, goal, target }),
  ]);

  const { data: started, error } = await safeAsync(() =>
    writeLearnerChange({ lockPlanIds: [facts.planId], userId }, (tx) =>
      startInDay({
        goal,
        missions,
        play,
        target,
        timeZone: facts.timeZone,
        today: facts.today,
        tx,
      }),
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
