import { type StudySessionBlock } from "@zoonk/db";
import "server-only";
import { getExamName } from "../exams/exam-name";
import { getWrongPenalty } from "../exams/scoring/mock-scoring";
import { readLearnerExamContent } from "../library/exams/words/learner-exam";
import { loadMilestoneCounts } from "../milestones/award-milestones";
import { getWeeklyActivity } from "../plans/_utils/selected-item-contract";
import { toIsoDate } from "../plans/planner/plan-calendar";
import { type PlanEffect } from "../plans/planner/plan-effect";
import { parsePlanPhases } from "../plans/planner/plan-state";
import { getFightWeek } from "../plans/planner/weekly-trickster-plan";
import { readBlockPayload } from "../sessions/block-payload";
import { type CheckpointKind, type WeeklyActivity, isTricksterDuel } from "../sessions/brain-power";
import { type StudySessionTimeZoneInput } from "../sessions/contract";
import { countBlockRecordings } from "./_utils/boss-recordings";
import { getAvailableChallengeStatus } from "./_utils/challenge-availability";
import { loadChallengeCall } from "./_utils/challenge-call";
import { loadChallengeMove } from "./_utils/challenge-move";
import { readBossOffer } from "./_utils/challenge-offer";
import { loadChallengeSize } from "./_utils/challenge-size";
import { loadChallengeTopics } from "./_utils/challenge-topics";
import { getAskablePassMark } from "./_utils/checkpoint-outcome";
import { loadResultReinforcement } from "./_utils/checkpoint-reinforcement";
import { isFinalBoss } from "./_utils/load-boss";
import { loadChallengeDay } from "./_utils/load-challenge-day";
import { isWeeklyChallengeItem } from "./_utils/load-weekly-challenge";
import {
  type ChallengeBlock,
  type OwnedChallenge,
  findOwnedChallenge,
  isChallengeCall,
} from "./_utils/owned-challenge";
import { isOnPath, isPathChallenge, loadPathChallengeDay } from "./_utils/path-challenge";
import { isWeeklyRematchOffered } from "./_utils/weekly-rematch";
import { type ChallengeCall, type ChallengeView, getChallengeAccess } from "./challenge-contract";
import { getCheckpointReward } from "./checkpoint-reward";
import { getPassMark } from "./checkpoint-rules";

export type ChallengeResult =
  | { challenge: ChallengeView; moved?: PlanEffect | null; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

function getKind(challenge: OwnedChallenge): CheckpointKind {
  if (isWeeklyChallengeItem(challenge.item)) {
    return "weekly";
  }

  return isFinalBoss({ boss: challenge.item, items: challenge.items }) ? "finalBoss" : "boss";
}

function findPhase(challenge: OwnedChallenge, weeklyActivity?: WeeklyActivity) {
  if (weeklyActivity === "trickster" || weeklyActivity === "conversation") {
    return null;
  }

  const phases = parsePlanPhases(challenge.plan.phases);
  const phase = phases[challenge.item.phase];

  return phase ? { index: challenge.item.phase, name: phase.name } : null;
}

function getOpenBlockId({
  block,
  todayBlock,
}: {
  block: ChallengeBlock | null;
  todayBlock: ChallengeBlock | null;
}): string | null {
  if (todayBlock) {
    return todayBlock.id;
  }

  return block?.status === "completed" ? block.id : null;
}

function getChallengePassMark({
  block,
  call,
  kind,
  size,
  weeklyActivity,
}: {
  block: Pick<StudySessionBlock, "payload"> | null;
  call: ChallengeCall | null;
  kind: CheckpointKind;
  size: { questions: number | null };
  weeklyActivity?: WeeklyActivity;
}): number | null {
  if (!isTricksterDuel({ kind, weeklyActivity })) {
    return null;
  }

  if (call) {
    return call.goals === null ? null : getPassMark(call.goals.length);
  }

  const { questions } = size;

  if (questions === null) {
    return null;
  }

  const payload = block ? readBlockPayload(block) : null;
  return payload?.checkpoint ? getAskablePassMark({ payload, questions }) : getPassMark(questions);
}

function loadRecordings({
  block,
  challenge,
}: {
  block: Pick<StudySessionBlock, "payload"> | null;
  challenge: OwnedChallenge;
}) {
  if (challenge.item.kind === "mock") {
    return 0;
  }

  if (block) {
    return countBlockRecordings(readBlockPayload(block).itemIds);
  }

  return readBossOffer(challenge)?.kind === "recording" ? null : 0;
}

function getChallengeActivity(
  item: OwnedChallenge["item"],
  block: Pick<StudySessionBlock, "payload"> | null,
) {
  const checkpoint = block && readBlockPayload(block).checkpoint;
  return checkpoint ? checkpoint.weeklyActivity : getWeeklyActivity(item);
}

function canRematch({
  item,
  lastResult,
  onPath,
  previewBlock,
  today,
  weeklyActivity,
}: {
  item: OwnedChallenge["item"];
  lastResult: Awaited<ReturnType<typeof loadChallengeDay>>["lastResult"];
  onPath: boolean;
  previewBlock: ChallengeBlock | null;
  today: Date;
  weeklyActivity?: WeeklyActivity;
}) {
  // On a path a fight that wasn't won can be fought again right away, the same day included.
  if (onPath) {
    return Boolean(lastResult && !lastResult.passed && item.status === "todo");
  }

  if (weeklyActivity === "trickster") {
    return Boolean(
      previewBlock &&
      isWeeklyRematchOffered(previewBlock) &&
      getFightWeek({ scheduledFor: previewBlock.session.localDate }) ===
        getFightWeek({ scheduledFor: today }),
    );
  }

  return Boolean(lastResult && !lastResult.passed && lastResult.localDate < today);
}

function getRematchStatus({
  rematch,
  status,
  weeklyActivity,
}: {
  rematch: boolean;
  status: Awaited<ReturnType<typeof loadChallengeDay>>["status"];
  weeklyActivity?: WeeklyActivity;
}) {
  return rematch && weeklyActivity === "trickster" && status === "tried" ? "ready" : status;
}

/** What the page says the challenge is: on a path, just what it is, with no day to wait for. */
function getShownStatus({
  onPath,
  rematch,
  status,
  weeklyActivity,
  ...available
}: Omit<Parameters<typeof getAvailableChallengeStatus>[0], "status"> & {
  onPath: boolean;
  rematch: boolean;
  status: ChallengeView["status"];
  weeklyActivity?: WeeklyActivity;
}) {
  return onPath
    ? status
    : getAvailableChallengeStatus({
        ...available,
        status: getRematchStatus({ rematch, status, weeklyActivity }),
      });
}

export async function getChallenge({
  input,
  movedBy,
  planItemId,
}: {
  input: Partial<StudySessionTimeZoneInput>;
  movedBy?: string | null;
  planItemId: string;
}): Promise<ChallengeResult> {
  const owned = await findOwnedChallenge({ planItemId, timeZone: input.timeZone });

  if (owned.status !== "ready") {
    return owned;
  }

  const { challenge } = owned;
  const { goal, item, today, userId } = challenge;
  const onPath = isOnPath(challenge);

  if (onPath && !isPathChallenge(challenge)) {
    return { status: "notFound" };
  }

  const kind = getKind(challenge);
  const isMock = item.kind === "mock";

  const {
    date,
    lastResult,
    plannedBlock,
    plusRequired,
    previewBlock,
    status,
    todayBlock,
    waitReason,
  } = onPath ? await loadPathChallengeDay(challenge) : await loadChallengeDay(challenge);

  const blockId = getOpenBlockId({ block: previewBlock, todayBlock });
  const questionBlock = plannedBlock ?? previewBlock;
  const weeklyActivity = getChallengeActivity(item, questionBlock);
  const isCall = await isChallengeCall({ block: questionBlock, challenge });

  const [size, move, counts, recordings, topics, call] = await Promise.all([
    loadChallengeSize({ block: previewBlock, call: isCall, challenge, plannedBlock }),
    loadChallengeMove({ challenge, movedBy, onPath, status, todayBlock }),
    loadMilestoneCounts(userId),
    loadRecordings({ block: questionBlock, challenge }),
    loadChallengeTopics({ block: questionBlock, call: isCall, challenge }),
    loadChallengeCall({
      blockId,
      call: isCall,
      challenge,
      checkpoint: questionBlock ? readBlockPayload(questionBlock).checkpoint : null,
    }),
  ]);

  const reinforcement = await loadResultReinforcement({ result: lastResult, userId });

  const rematch = canRematch({ item, lastResult, onPath, previewBlock, today, weeklyActivity });

  const shown = getShownStatus({
    block: previewBlock,
    call,
    isMock,
    onPath,
    rematch,
    size,
    status,
    weeklyActivity,
  });

  return {
    challenge: {
      access: getChallengeAccess({ plusRequired, preparing: size.preparing }),
      blockId,
      call,
      canMove: move.canMove,
      date,
      estimatedMinutes: size.estimatedMinutes,
      examName: isMock ? getExamName({ blueprint: goal.examBlueprint, goal }) : null,
      fullLength: size.fullLength,
      goalId: goal.id,
      kind,
      leftOut: size.leftOut,
      locked: plusRequired,
      minutes: size.minutes,
      mock: isMock,
      netScored: size.netScored,
      number: size.number,
      passMark: getChallengePassMark({ block: questionBlock, call, kind, size, weeklyActivity }),
      phase: findPhase(challenge, weeklyActivity),
      planItemId: item.id,
      questions: size.questions,
      recordings,
      reinforcementLessons: reinforcement.length,
      rematch,
      result: lastResult
        ? { correct: lastResult.correct, passed: lastResult.passed, total: lastResult.total }
        : null,
      reward: getCheckpointReward({ counts, kind, mock: isMock, weeklyActivity }),
      sections: size.sections,
      startTime: size.startTime ?? goal.studyTime,
      status: shown,
      timeZone: size.startTime ? size.timeZone : null,
      title: item.titleSnapshot,
      today: toIsoDate(today),
      topics,
      waitReason,
      ...(weeklyActivity && { weeklyActivity }),
      written: size.written,
      wrongPenalty: isMock
        ? getWrongPenalty(
            goal.examBlueprint ? readLearnerExamContent(goal.examBlueprint).structure : null,
          )
        : 0,
    },
    moved: move.moved,
    status: "ready",
  };
}
