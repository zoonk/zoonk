import { readChallengeResults } from "../../learner/facts/challenge-results";
import "server-only";
import { readTodayPlanSession } from "../../learner/facts/today-plan-session";
import { getWeeklyActivity } from "../../plans/_utils/selected-item-contract";
import { readUnitCallFact } from "../../plans/_utils/unit-call-fact";
import { parsePlanSettings } from "../../plans/planner/plan-state";
import { previewTodayBlocks } from "../../sessions/_utils/read-study-day";
import { type StudySessionRow } from "../../sessions/_utils/study-session-access";
import { readBlockPayload } from "../../sessions/block-payload";
import { getStoredBlockWait } from "../../sessions/block-wait";
import { readTodayBlockStatus } from "./challenge-day";
import { needsPlus } from "./challenge-plus";
import { isChallengeReached } from "./challenge-reach";
import { getChallengeStatus } from "./challenge-status";
import { getChallengeTimings } from "./challenge-timing";
import { getWaitingTiming } from "./challenge-timing-view";
import { type CheckpointResult } from "./checkpoint-results";
import { type ChallengeBlock, type OwnedChallenge, findChallengeBlock } from "./owned-challenge";

export function loadResults({ item, items, userId }: OwnedChallenge) {
  if (item.kind === "boss") {
    return readChallengeResults(
      userId,
      items.flatMap((entry) => (entry.kind === "boss" ? [entry.id] : [])),
    );
  }

  return getWeeklyActivity(item) === "trickster"
    ? readChallengeResults(userId, [item.id])
    : new Map<string, CheckpointResult>();
}

function getSavedChallengeBlock({
  planItemId,
  session,
}: {
  planItemId: string;
  session: StudySessionRow | null;
}): ChallengeBlock | null {
  const block = session?.blocks.findLast((row) => readBlockPayload(row).planItemId === planItemId);
  return block && session ? { ...block, session } : null;
}

function isOfferedBeforeOpen({
  challenge,
  heldToday,
  plusRequired,
}: {
  challenge: OwnedChallenge;
  heldToday: boolean;
  plusRequired: boolean;
}): boolean {
  return heldToday && !plusRequired && challenge.goal.status === "active";
}

function previewChallengeDay(challenge: OwnedChallenge) {
  const { goal, item, timeZone, userId } = challenge;

  return (item.kind === "boss" || getWeeklyActivity(item) === "trickster") && item.status === "todo"
    ? previewTodayBlocks(userId, goal.id, timeZone)
    : [];
}

function getHeldChallengeBlock({
  planItemId,
  previewBlocks,
  todayBlock,
}: {
  planItemId: string;
  previewBlocks: Awaited<ReturnType<typeof previewTodayBlocks>>;
  todayBlock: ChallengeBlock | null;
}) {
  return todayBlock ?? previewBlocks.find((row) => row.payload.planItemId === planItemId);
}

export async function loadChallengeDay(challenge: OwnedChallenge) {
  const { goal, item, timeZone, today, userId } = challenge;
  const savedDayRead = readTodayPlanSession(userId, goal.id, timeZone);

  const [results, plusRequired, block, savedDay, previewBlocks] = await Promise.all([
    loadResults(challenge),
    needsPlus(challenge),
    findChallengeBlock({ challenge }),
    savedDayRead,
    savedDayRead.then((saved) => (saved ? [] : previewChallengeDay(challenge))),
  ]);

  const todayBlocks = savedDay?.blocks ?? previewBlocks;

  const due =
    item.kind === "boss"
      ? isChallengeReached({ boss: item, items: challenge.items })
      : item.scheduledFor !== null && item.scheduledFor <= today && item.status === "todo";

  const timing =
    item.kind === "boss"
      ? getChallengeTimings({
          goal,
          items: challenge.items,
          results,
          settings: parsePlanSettings(challenge.plan.settings),
          today,
          todayBlocks,
          todaySessionDate: savedDay?.localDate,
        }).get(item.id)
      : null;

  const todayBlock = getSavedChallengeBlock({ planItemId: item.id, session: savedDay });

  const heldBlock = getHeldChallengeBlock({ planItemId: item.id, previewBlocks, todayBlock });

  const offered =
    !savedDay &&
    !readUnitCallFact(item.facts) &&
    (getWeeklyActivity(item) !== "trickster" || Boolean(heldBlock)) &&
    isOfferedBeforeOpen({
      challenge,
      heldToday: item.kind === "boss" ? timing?.when === "nextSession" : due,
      plusRequired,
    });

  const status = getChallengeStatus({
    due,
    itemStatus: item.status,
    plusRequired,
    todayBlockStatus: offered
      ? "pending"
      : await readTodayBlockStatus({ isMock: item.kind === "mock", todayBlock }),
  });

  return {
    ...getWaitingTiming({ challenge, due, status, timing }),
    lastResult: results.get(item.id) ?? null,
    plannedBlock: offered ? heldBlock : undefined,
    plusRequired,
    previewBlock: offered ? null : (todayBlock ?? block),
    todayBlock,
    waitReason: heldBlock ? getStoredBlockWait({ block: heldBlock, blocks: todayBlocks }) : null,
  };
}
