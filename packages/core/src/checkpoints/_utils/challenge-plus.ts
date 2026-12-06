import { getWeeklyActivity } from "../../plans/_utils/selected-item-contract";
import { readUnitCallFact } from "../../plans/_utils/unit-call-fact";
import { loadExamPrepAccess } from "../../sessions/_utils/load-exam-access";
import "server-only";
import { type OwnedChallenge, findChallengeBlock, getTodayBlock } from "./owned-challenge";
import { arePhaseChallengesRequired, isPhaseChallengeLocked } from "./phase-challenge-access";
import { isWeeklyCall } from "./weekly-call";
import { readSavedWeeklyFormat } from "./weekly-conversation";

async function findTodayBlock(challenge: OwnedChallenge) {
  return getTodayBlock({ block: await findChallengeBlock({ challenge }), today: challenge.today });
}

/** A language call on today's saved block keeps the lock it was started under; Plus gates only the next one. */
async function needsPlusForCall(challenge: OwnedChallenge): Promise<boolean> {
  const { goal, userId } = challenge;
  const block = await findTodayBlock(challenge);

  return block
    ? isPhaseChallengeLocked({ block, goalKind: goal.kind, userId })
    : !(await arePhaseChallengesRequired({ goalKind: goal.kind, userId }));
}

async function needsPlusForWeekly(challenge: OwnedChallenge): Promise<boolean> {
  const block = await findTodayBlock(challenge);

  if (!block) {
    return getWeeklyActivity(challenge.item) === "conversation" && !(await isWeeklyCall(challenge));
  }

  const saved = await readSavedWeeklyFormat({ block, goal: challenge.goal });
  return saved.plusRequired;
}

export async function needsPlus(challenge: OwnedChallenge): Promise<boolean> {
  const { goal, item } = challenge;

  if (goal.kind === "language" && (item.kind === "boss" || readUnitCallFact(item.facts))) {
    return needsPlusForCall(challenge);
  }

  if (goal.kind === "language" && item.kind === "checkpoint") {
    return needsPlusForWeekly(challenge);
  }

  if (item.status !== "todo" || (item.kind !== "mock" && item.kind !== "boss")) {
    return false;
  }

  const access = await loadExamPrepAccess({ goal });
  return item.kind === "mock" ? !access.includesMockExams : false;
}
