import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { studyGoalAt } from "../learner/_utils/goal-time-zone";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { type PathItem } from "../plans/path/path-items";
import { pausedBlockTiming } from "../sessions/_utils/block-timing";
import { buildSkipStory } from "../sessions/_utils/story-beats";
import { readBlockPayload } from "../sessions/block-payload";
import { type MissionDocument } from "../sessions/missions/catalog";
import { withTurn } from "./_utils/dated-mocks";
import { ensureDayRecord, loadNewDayMissions } from "./_utils/day-record";
import { loadGoalNext } from "./_utils/load-goal-next";
import { ensureOpenSet } from "./_utils/open-set";
import { isRequiredSet } from "./_utils/planned-set";
import { loadSetDoneBeat } from "./_utils/set-done";
import { loadSetFacts } from "./_utils/set-facts";
import { settleOpenSet } from "./_utils/settle-stop";
import { owePath } from "./_utils/start-in-set";
import { findStopTarget } from "./_utils/stop-target";
import { changedStop, writeStop } from "./_utils/write-stop";
import { type SkipStopInput, type SkipStopResult } from "./stop-action-contract";

type Skip = {
  goal: Goal;
  input: SkipStopInput;
  /** The day's missions, picked before the transaction when the day has no record yet. */
  missions: MissionDocument | null;
  now: Date;
  /** The path read before the transaction, for a plan still laid out on dates; null otherwise. */
  projected: readonly PathItem[] | null;
};

type SkipOutcome =
  | { setId: string | null; status: "skipped" }
  | { status: "changed" }
  | { status: "notSkippable" };

/** A block the learner left mid-way is passed over with its stop, keeping the time it took. */
async function skipBlock(tx: TransactionClient, { blockId, now }: { blockId: string; now: Date }) {
  const block = await tx.studySessionBlock.findUnique({ where: { id: blockId } });

  if (!block || block.status !== "active") {
    return;
  }

  await tx.studySessionBlock.update({
    data: {
      payload: {
        ...readBlockPayload(block),
        skippedAt: now.toISOString(),
        timing: pausedBlockTiming({ block, now }),
      },
      status: "skipped",
    },
    where: { id: blockId },
  });
}

/** Skipping the day's Review claims it, so it's gone for the day and leaves nothing behind. */
async function skipReview(
  tx: TransactionClient,
  { goal, input, missions, now, projected }: Skip,
): Promise<SkipOutcome> {
  const { timeZone } = input;
  const facts = await loadSetFacts({ client: tx, goal, now, projected, timeZone });

  if (!facts) {
    return { status: "changed" };
  }

  const day = await ensureDayRecord(tx, { goal, missions, today: facts.today });
  const block = day.blocks.find((row) => readBlockPayload(row).daily);

  if (block?.status === "completed") {
    return { status: "changed" };
  }

  await tx.studySession.update({
    data: { reviewClaimedAt: day.reviewClaimedAt ?? now },
    where: { id: day.id },
  });

  if (block) {
    await skipBlock(tx, { blockId: block.id, now });
  }

  return { setId: null, status: "skipped" };
}

/** Skipping a mock the learner dated takes it off their plan, with its sitting when one started. */
async function skipTurn(
  tx: TransactionClient,
  { goal, input, now, projected }: Skip,
): Promise<SkipOutcome> {
  const facts = await loadSetFacts({ client: tx, goal, now, projected, timeZone: input.timeZone });
  const turn = facts?.turns.find((candidate) => candidate.id === input.setId);

  if (!facts || !turn || (turn.status !== "due" && turn.status !== "active")) {
    return { status: "changed" };
  }

  if (turn.blockId) {
    await skipBlock(tx, { blockId: turn.blockId, now });
  }

  // A started one stays, over once its block is skipped, so its day can't be dated again.
  await tx.plan.update({
    data: {
      inputVersion: { increment: 1 },
      settings: withTurn({
        change: (saved) => (saved.blockId ? saved : null),
        settings: facts.settings,
        turnId: turn.id,
      }),
    },
    where: { id: facts.planId },
  });

  return { setId: null, status: "skipped" };
}

/**
 * Skips a stop of the goal's set, opening the set first when the goal has none. The stop leaves
 * nothing to come back to, except a lesson, which stays on the path for a later set. Skipping the
 * last stop finishes the set and opens the next one.
 */
async function skipSetStop(
  tx: TransactionClient,
  { goal, input, now, projected }: Skip,
): Promise<SkipOutcome> {
  const { timeZone } = input;
  const facts = await loadSetFacts({ client: tx, goal, now, projected, timeZone });
  const set = facts && (await ensureOpenSet(tx, { facts, goal, now }));
  const opened = typeof set === "object" ? set : null;
  const stop = opened?.stops.find((saved) => saved.key === input.stopKey);

  if (!facts || !opened || !stop || stop.status !== "todo" || input.setId !== opened.id) {
    return { status: "changed" };
  }

  if (
    isRequiredSet({ phaseChallengesRequired: facts.phaseChallengesRequired, stops: opened.stops })
  ) {
    return { status: "notSkippable" };
  }

  if (stop.blockId) {
    await skipBlock(tx, { blockId: stop.blockId, now });
  }

  await tx.goalSetStop.update({
    data: { finishedAt: now, status: "skipped" },
    where: { id: stop.id },
  });

  await owePath(tx, { facts, goal });
  await settleOpenSet(tx, { goalId: goal.id, now });

  return { setId: opened.id, status: "skipped" };
}

async function skipOwnedStop({
  goal: saved,
  input,
}: Pick<Skip, "goal" | "input">): Promise<SkipStopResult> {
  const now = new Date();
  const goal = await studyGoalAt({ goal: saved, now, timeZone: input.timeZone });
  const facts = await loadSetFacts({ goal, now, timeZone: input.timeZone });

  if (!facts) {
    return { status: "notFound" };
  }

  const target = findStopTarget({
    facts,
    goalId: goal.id,
    setId: input.setId,
    stopKey: input.stopKey,
  });

  const skip: Skip = {
    goal,
    input,
    missions: target.kind === "review" ? await loadNewDayMissions({ facts, goal, now }) : null,
    now,
    projected: facts.oldLayout ? facts.items : null,
  };

  const outcome =
    target.kind === "changed"
      ? { status: "changed" as const }
      : await writeStop({ facts, goal, timeZone: input.timeZone }, (tx) => {
          if (target.kind === "turn") {
            return skipTurn(tx, skip);
          }

          return target.kind === "review" ? skipReview(tx, skip) : skipSetStop(tx, skip);
        });

  if (outcome.status === "stale") {
    return changedStop(input);
  }

  if (outcome.status === "notSkippable") {
    return outcome;
  }

  revalidateCacheTags([getGoalsCacheTag(goal.userId)]);

  const next = await loadGoalNext({ goal, now: new Date(), timeZone: input.timeZone });

  if (!next) {
    return { status: "notFound" };
  }

  if (outcome.status === "changed") {
    return { next, status: "changed" };
  }

  const beat = outcome.setId
    ? await loadSetDoneBeat({ goalFinished: next.status === "finished", setId: outcome.setId })
    : null;

  // A set whose every stop was skipped earned nothing, so it has no story to tell.
  if (!beat?.stops.some((stop) => stop.status === "done")) {
    return { next, status: "skipped", story: null };
  }

  const { id: _id, kind: _kind, ...finishedSet } = beat;
  const offer = next.status === "finished" ? next.offer : null;

  return { next, status: "skipped", story: buildSkipStory({ finishedSet, offer }) };
}

/**
 * Skips a stop of the signed-in learner's goal, or the day's Review. A skip leaves no debt: nothing
 * counts it and nothing brings a skipped practice, fight, long task or Review back.
 */
export async function skipStop(input: SkipStopInput): Promise<SkipStopResult> {
  const owned = await findOwnedGoal(input.goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  return owned.goal.status === "active"
    ? skipOwnedStop({ goal: owned.goal, input })
    : { status: "goalNotActive" };
}
