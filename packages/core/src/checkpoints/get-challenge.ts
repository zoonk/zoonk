import { type StudySessionBlock } from "@zoonk/db";
import "server-only";
import { listAvailableGlasses } from "../milestones/_utils/owned-glasses";
import { parsePlanPhases } from "../plans/path/plan-state";
import { readBlockPayload } from "../sessions/block-payload";
import { type CheckpointKind, type WeeklyActivity, isTricksterDuel } from "../sessions/brain-power";
import { type StudySessionTimeZoneInput } from "../sessions/contract";
import { countBlockRecordings } from "./_utils/boss-recordings";
import { loadChallengeCall } from "./_utils/challenge-call";
import { readBossOffer } from "./_utils/challenge-offer";
import { loadChallengeSize } from "./_utils/challenge-size";
import { loadChallengeTopics } from "./_utils/challenge-topics";
import { getAskablePassMark } from "./_utils/checkpoint-outcome";
import { loadResultReinforcement } from "./_utils/checkpoint-reinforcement";
import { isFinalBoss } from "./_utils/load-boss";
import { type OwnedChallenge, findOwnedChallenge, isChallengeCall } from "./_utils/owned-challenge";
import { isPathChallenge, loadPathChallenge } from "./_utils/path-challenge";
import { type ChallengeCall, type ChallengeView, getChallengeAccess } from "./challenge-contract";
import { getCheckpointReward } from "./checkpoint-reward";
import { getPassMark } from "./checkpoint-rules";

export type ChallengeResult =
  | { challenge: ChallengeView; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

function getKind(challenge: OwnedChallenge): CheckpointKind {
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

export async function getChallenge({
  input,
  planItemId,
}: {
  input: Partial<StudySessionTimeZoneInput>;
  planItemId: string;
}): Promise<ChallengeResult> {
  const owned = await findOwnedChallenge({ planItemId, timeZone: input.timeZone });

  if (owned.status !== "ready") {
    return owned;
  }

  const { challenge } = owned;
  const { goal, item, userId } = challenge;

  if (!isPathChallenge(challenge)) {
    return { status: "notFound" };
  }

  const kind = getKind(challenge);

  const {
    activeBlock,
    lastResult,
    plusRequired,
    previewBlock: questionBlock,
    status,
  } = await loadPathChallenge(challenge);

  const blockId =
    activeBlock?.id ?? (questionBlock?.status === "completed" ? questionBlock.id : null);

  const weeklyActivity = questionBlock
    ? readBlockPayload(questionBlock).checkpoint?.weeklyActivity
    : undefined;

  const isCall = isChallengeCall(challenge);

  const [size, glasses, recordings, topics, call] = await Promise.all([
    loadChallengeSize({ block: questionBlock, call: isCall, challenge }),
    listAvailableGlasses(userId),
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

  const rematch = Boolean(lastResult && !lastResult.passed && item.status === "todo");

  return {
    challenge: {
      access: getChallengeAccess({ plusRequired, preparing: size.preparing }),
      blockId,
      call,
      estimatedMinutes: size.estimatedMinutes,
      fullLength: size.fullLength,
      goalId: goal.id,
      kind,
      leftOut: size.leftOut,
      locked: plusRequired,
      minutes: size.minutes,
      mock: false,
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
      reward: getCheckpointReward({ kind, mock: false, owned: glasses, weeklyActivity }),
      sections: size.sections,
      status,
      title: item.titleSnapshot,
      topics,
      ...(weeklyActivity && { weeklyActivity }),
      written: size.written,
      wrongPenalty: 0,
    },
    status: "ready",
  };
}
