import { type StudySessionBlock } from "@zoonk/db";
import "server-only";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../language/reading-script/_utils/learner-script";
import { countChallengeWins } from "../milestones/_utils/challenge-wins";
import { listAvailableGlasses } from "../milestones/_utils/owned-glasses";
import { readPathItem } from "../plans/path/build-path";
import { listPathStages } from "../plans/path/path-stages";
import { readBlockPayload } from "../sessions/block-payload";
import { type CheckpointKind } from "../sessions/brain-power";
import { countBlockRecordings } from "./_utils/boss-recordings";
import { loadChallengeCall } from "./_utils/challenge-call";
import { loadChallengeSize } from "./_utils/challenge-size";
import { loadChallengeTopics } from "./_utils/challenge-topics";
import { getAskablePassMark } from "./_utils/checkpoint-outcome";
import { loadResultReinforcement } from "./_utils/checkpoint-reinforcement";
import { loadFightPreview } from "./_utils/fight-preview";
import { type OwnedChallenge, findOwnedChallenge, isChallengeCall } from "./_utils/owned-challenge";
import { getChallengeKey, loadPathChallenge } from "./_utils/path-challenge";
import { type ChallengeView } from "./challenge-contract";
import { type CheckpointReward, getCheckpointReward } from "./checkpoint-reward";
import { getPassMark } from "./checkpoint-rules";

export type ChallengeResult =
  | { challenge: ChallengeView; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

function getChallengePassMark({
  block,
  size,
}: {
  block: Pick<StudySessionBlock, "payload"> | null;
  size: { questions: number | null };
}): number | null {
  const { questions } = size;

  if (questions === null) {
    return null;
  }

  const payload = block ? readBlockPayload(block) : null;
  return payload?.checkpoint ? getAskablePassMark({ payload, questions }) : getPassMark(questions);
}

function findStage({ challenge, key }: { challenge: OwnedChallenge; key: string }) {
  const stages = listPathStages(challenge.items.flatMap((row) => readPathItem(row) ?? []));
  const stage = stages.find((row) => row.end?.key === key);

  return { isLast: stage !== undefined && stage === stages.at(-1), number: stage?.number ?? null };
}

function getKind({ isCall, isLast }: { isCall: boolean; isLast: boolean }): CheckpointKind {
  if (isCall) {
    return "weekly";
  }

  return isLast ? "finalBoss" : "boss";
}

async function loadReward({
  isCall,
  kind,
  userId,
}: {
  isCall: boolean;
  kind: CheckpointKind;
  userId: string;
}): Promise<CheckpointReward> {
  if (isCall) {
    return { badge: false, brainPower: 0, glasses: null };
  }

  const [owned, wins] = await Promise.all([
    listAvailableGlasses(userId),
    countChallengeWins(userId),
  ]);

  return getCheckpointReward({ kind, owned, wins });
}

function toResultView(result: ChallengeView["result"]): ChallengeView["result"] {
  return result && { correct: result.correct, passed: result.passed, total: result.total };
}

export async function getChallenge({
  planItemId,
}: {
  planItemId: string;
}): Promise<ChallengeResult> {
  const owned = await findOwnedChallenge({ planItemId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { challenge } = owned;
  const { goal, item, userId } = challenge;

  const key = getChallengeKey(challenge);

  if (!key) {
    return { status: "notFound" };
  }

  const isCall = isChallengeCall(challenge);

  const stage = findStage({ challenge, key });
  const kind = getKind({ isCall, isLast: stage.isLast });

  const {
    activeBlock,
    lastResult,
    plusRequired,
    previewBlock: questionBlock,
    status,
  } = await loadPathChallenge(challenge);

  const blockId =
    activeBlock?.id ?? (questionBlock?.status === "completed" ? questionBlock.id : null);

  const call = await loadChallengeCall({
    blockId,
    call: isCall,
    challenge,
    checkpoint: questionBlock ? readBlockPayload(questionBlock).checkpoint : null,
  });

  const preview = questionBlock ? null : await loadFightPreview(challenge);
  const asked = questionBlock ? readBlockPayload(questionBlock) : preview;

  const [size, reward, recordings, topics, reinforcement] = await Promise.all([
    loadChallengeSize({
      block: questionBlock,
      callMinutes: isCall ? (call?.minutes ?? 0) : null,
      preview,
      userId,
    }),
    loadReward({ isCall, kind, userId }),
    countBlockRecordings(asked?.itemIds ?? []),
    loadChallengeTopics({ block: questionBlock, call: isCall, challenge, preview }),
    loadResultReinforcement({ result: lastResult, userId }),
  ]);

  const rematch = Boolean(lastResult && !lastResult.passed && status !== "done");

  const view: Extract<ChallengeResult, { status: "ready" }> = {
    challenge: {
      access: plusRequired ? "plusRequired" : "open",
      blockId,
      call,
      goalId: goal.id,
      kind,
      locked: plusRequired,
      minutes: size.minutes,
      passMark: isCall ? null : getChallengePassMark({ block: questionBlock, size }),
      planItemId: item.id,
      questions: size.questions,
      recordings,
      reinforcementLessons: reinforcement.length,
      rematch,
      result: toResultView(lastResult),
      reward,
      stage: stage.number,
      status,
      title: item.titleSnapshot,
      topics,
    },
    status: "ready",
  };

  return inLearnerScript(view, { language: getGoalContentLanguage(goal), userId });
}
