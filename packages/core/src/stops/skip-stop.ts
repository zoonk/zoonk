import "server-only";
import {
  type Goal,
  type Milestone,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { studyGoalAt } from "../learner/_utils/goal-time-zone";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { awardMilestonesIn, trackAwardedMilestones } from "../milestones/award-milestones";
import { exemptKnownClosers } from "../plans/path/known-closers";
import { isAllSkipped, isOnlyPathLesson } from "../plans/path/path-stages";
import { pausedBlockTiming } from "../sessions/_utils/block-timing";
import { buildSkipStory } from "../sessions/_utils/story-beats";
import { readBlockPayload, toBlockPayload } from "../sessions/block-payload";
import { type CompletionStory } from "../sessions/completion-story-contract";
import { type MissionDocument } from "../sessions/missions/catalog";
import { withTurn } from "./_utils/dated-mocks";
import { ensureDayRecord, loadNewDayMissions } from "./_utils/day-record";
import { type FinishFacts, settleFinishedStop } from "./_utils/finish-facts";
import { loadGoalNext } from "./_utils/goal-agenda";
import { owePreparation } from "./_utils/owe-preparation";
import { type PathFacts, loadPathFacts } from "./_utils/path-facts";
import { loadSavedFacts } from "./_utils/save-path";
import { type SkipOffer, toMistakesSkipOffer, toSkipOffer } from "./_utils/skip-offer";
import { type MistakesInputs, loadStartMistakesInputs } from "./_utils/stage-mistakes";
import { type StopTarget, findStopTarget } from "./_utils/stop-target";
import { changedStop, writeStop } from "./_utils/write-stop";
import { type GoalNext } from "./goal-next-contract";
import { type SkipStopInput, type SkipStopResult } from "./stop-action-contract";

type Skip = {
  goal: Goal;
  input: SkipStopInput;
  missions: MissionDocument | null;
  /** What picks a stage's mistakes, read before the lock when the skip names them. */
  mistakes?: MistakesInputs;
  now: Date;
};

type PathTarget = Extract<StopTarget, { kind: "path" }>;

type SkipOutcome =
  /** `ended` is what a skipped path stop left behind it, with the stop's id and the glasses it earned. */
  | { ended?: { earned: Milestone[]; facts: FinishFacts; itemId: string }; status: "skipped" }
  | { status: "changed" };

async function skipBlock(tx: TransactionClient, { blockId, now }: { blockId: string; now: Date }) {
  const block = await tx.query.studySessionBlocks.findFirst({ where: { id: blockId } });

  if (!block || block.status !== "active") {
    return;
  }

  foundRow(
    await tx
      .update(tables.studySessionBlocks)
      .set({
        payload: {
          ...readBlockPayload(block),
          skippedAt: now.toISOString(),
          timing: pausedBlockTiming({ block, now }),
        },
        status: "skipped",
      })
      .where(eq(tables.studySessionBlocks.id, blockId))
      .returning({ id: tables.studySessionBlocks.id }),
  );
}

/**
 * Keeps that something offered was passed over before it started, so it isn't offered again. The
 * record has no start time, so it counts as no activity.
 */
async function recordSkip(
  tx: TransactionClient,
  {
    facts,
    offer: { claim, kind, payload },
    skip: { goal, missions, now },
  }: { facts: PathFacts; offer: SkipOffer; skip: Skip },
) {
  const day = await ensureDayRecord(tx, { goal, missions, today: facts.today });
  const position = Math.max(-1, ...day.blocks.map((block) => block.position)) + 1;

  await tx
    .insert(tables.studySessionBlocks)
    .values({
      ...claim,
      kind,
      payload: toBlockPayload({ ...payload, skippedAt: now.toISOString() }),
      position,
      sessionId: day.id,
      status: "skipped",
    });
}

/** Skipping a mock the learner dated takes it off their plan, with its sitting when one started. */
async function skipTurn(
  tx: TransactionClient,
  {
    facts,
    skip: { now },
    target: { turn },
  }: { facts: PathFacts; skip: Skip; target: Extract<StopTarget, { kind: "turn" }> },
): Promise<SkipOutcome> {
  if (turn.blockId) {
    await skipBlock(tx, { blockId: turn.blockId, now });
  }

  // A started one stays, over once its block is skipped, so its day can't be dated again.
  foundRow(
    await tx
      .update(tables.plans)
      .set({
        inputVersion: sql`${tables.plans.inputVersion} + 1`,
        settings: withTurn({
          change: (saved) => (saved.blockId ? saved : null),
          settings: facts.settings,
          turnId: turn.id,
        }),
      })
      .where(eq(tables.plans.id, facts.planId))
      .returning({ id: tables.plans.id }),
  );

  return { status: "skipped" };
}

/** Skipping the day's Review claims it, so it's gone for the day and leaves nothing behind. */
async function skipReview(
  tx: TransactionClient,
  { facts, skip: { goal, missions, now } }: { facts: PathFacts; skip: Skip },
): Promise<SkipOutcome> {
  const day = await ensureDayRecord(tx, { goal, missions, today: facts.today });
  const block = day.blocks.find((row) => readBlockPayload(row).daily);

  if (block?.status === "completed") {
    return { status: "changed" };
  }

  foundRow(
    await tx
      .update(tables.studySessions)
      .set({ reviewClaimedAt: day.reviewClaimedAt ?? now })
      .where(eq(tables.studySessions.id, day.id))
      .returning({ id: tables.studySessions.id }),
  );

  if (block) {
    await skipBlock(tx, { blockId: block.id, now });
  }

  return { status: "skipped" };
}

/**
 * Closing stops with nothing left to ask once this lesson is skipped, which a rebuilt path wouldn't
 * hold either: the block's own closer, and the stage's fight, which covers the whole stage.
 */
function listEmptyClosers({
  facts,
  target: { block, item, stage },
}: {
  facts: PathFacts;
  target: PathTarget;
}): string[] {
  const started = new Set(facts.active.flatMap(({ payload }) => payload.planItemId ?? []));
  const fight = stage.end?.kind === "boss" ? stage.end : null;

  return [...new Set([block.closer, fight])].flatMap((closer) => {
    const covered = (closer?.kind === "boss" ? stage.blocks : [block]).flatMap(({ lessons }) =>
      lessons.map((row) => (row.id === item.id ? { ...row, status: "skipped" as const } : row)),
    );

    return closer?.id &&
      closer.status === "todo" &&
      isAllSkipped(covered) &&
      !started.has(closer.id)
      ? [closer.id]
      : [];
  });
}

async function skipPathStop(
  tx: TransactionClient,
  { facts: before, skip, target }: { facts: PathFacts; skip: Skip; target: PathTarget },
): Promise<SkipOutcome> {
  const { active, item } = target;
  const { goal, input, now } = skip;

  if (item.status !== "todo" || !item.id || isOnlyPathLesson({ item, items: before.items })) {
    return { status: "changed" };
  }

  if (active) {
    await skipBlock(tx, { blockId: active.id, now });
  }

  foundRow(
    await tx
      .update(tables.planItems)
      .set({ status: "skipped" })
      .where(eq(tables.planItems.id, item.id))
      .returning({ id: tables.planItems.id }),
  );

  const facts = await settleFinishedStop(tx, {
    itemId: item.id,
    now,
    outcome: "skipped",
    wasTodo: true,
  });

  const empty = item.kind === "lesson" ? listEmptyClosers({ facts: before, target }) : [];

  if (empty.length > 0) {
    await tx.delete(tables.planItems).where(matching.planItems({ id: { in: [...empty] } }));
  }

  await exemptKnownClosers(tx, { goalId: goal.id });

  const after = await loadPathFacts({ client: tx, goal, now, timeZone: input.timeZone });

  if (after) {
    await owePreparation(tx, { facts: after, goal, now });
  }

  // A language's stage has no fight to win, so skipping its last stop can complete it.
  const earned = await awardMilestonesIn(tx, { brainPower: null, userId: goal.userId });

  return { ended: { earned, facts, itemId: item.id }, status: "skipped" };
}

async function skipTarget(tx: TransactionClient, skip: Skip): Promise<SkipOutcome> {
  const { goal, input, now } = skip;
  const facts = await loadPathFacts({ client: tx, goal, now, timeZone: input.timeZone });
  const target = facts && findStopTarget({ facts, stopKey: input.stopKey });

  if (!facts || !target || target.kind === "changed") {
    return { status: "changed" };
  }

  if (target.kind === "review") {
    return skipReview(tx, { facts, skip });
  }

  if (target.kind === "path") {
    return skipPathStop(tx, { facts, skip, target });
  }

  if (target.kind === "turn") {
    return skipTurn(tx, { facts, skip, target });
  }

  const offer =
    target.kind === "mistakes"
      ? await toMistakesSkipOffer(tx, { facts, goal, inputs: skip.mistakes, stage: target.stage })
      : toSkipOffer(target);

  if (!offer) {
    return { status: "changed" };
  }

  await (offer.active
    ? skipBlock(tx, { blockId: offer.active.id, now })
    : recordSkip(tx, { facts, offer, skip }));

  return { status: "skipped" };
}

function toSkipStory({
  ended,
  next,
}: {
  ended: Extract<SkipOutcome, { status: "skipped" }>["ended"];
  next: GoalNext;
}): CompletionStory | null {
  return ended?.facts.finishedBlock?.stops.some((stop) => stop.status === "done")
    ? buildSkipStory({
        completionId: ended.itemId,
        facts: ended.facts,
        offer: next.status === "finished" ? next.offer : null,
      })
    : null;
}

async function skipOwnedStop({
  goal: saved,
  input,
}: Pick<Skip, "goal" | "input">): Promise<SkipStopResult> {
  const now = new Date();
  const { stopKey, timeZone } = input;
  const goal = await studyGoalAt({ goal: saved, now, timeZone });
  const facts = await loadSavedFacts({ goal, now, timeZone });

  if (!facts) {
    return { status: "notFound" };
  }

  const target = findStopTarget({ facts, stopKey });

  const skip: Skip = {
    goal,
    input,
    missions:
      target.kind === "path" || target.kind === "changed"
        ? null
        : await loadNewDayMissions({ facts, goal, now }),
    mistakes: target.kind === "mistakes" ? await loadStartMistakesInputs(goal) : undefined,
    now,
  };

  const outcome =
    target.kind === "changed"
      ? { status: "changed" as const }
      : await writeStop({ changesPath: target.kind === "path", facts, goal, timeZone }, (tx) =>
          skipTarget(tx, skip),
        );

  if (outcome.status === "stale") {
    return changedStop(input);
  }

  revalidateCacheTags([getGoalsCacheTag(goal.userId), getLearnerModelCacheTag(goal.userId)]);

  if (outcome.status === "skipped") {
    trackAwardedMilestones(goal.userId, outcome.ended?.earned ?? []);
  }

  const next = await loadGoalNext({ goal, now: new Date(), timeZone });

  if (!next) {
    return { status: "notFound" };
  }

  return outcome.status === "changed"
    ? { next, status: "changed" }
    : { next, status: "skipped", story: toSkipStory({ ended: outcome.ended, next }) };
}

/**
 * Skips a stop of the signed-in learner's goal. Nothing brings it back by itself: a lesson waits
 * among what the plan shows as skipped, a closing stop stays free to play from the plan, and a long
 * task, a lesson that came back, a stage's mistakes or the day's Review is gone.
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
