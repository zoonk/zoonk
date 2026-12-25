import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";
import { loadMissingSteps } from "./_utils/missing-steps";
import {
  type MissionRecord,
  isResolved,
  listFinishedMissions,
  toMissionStates,
} from "./_utils/mission-states";
import { loadEarnedSteps } from "./_utils/step-facts";
import { type OnboardingMissionKey } from "./catalog";

type LockedRecord = MissionRecord & { resolvedAt: Date | null };

export type OnboardingSettlement = { finished: OnboardingMissionKey[] };

const NOTHING_FINISHED: OnboardingSettlement = { finished: [] };

const finishedInWrite = new AsyncLocalStorage<Set<OnboardingMissionKey>>();

/**
 * Internal: runs a learner's write and returns the missions every settlement inside it finished,
 * however deep it ran (an upload inside a goal's creation, a plan change inside an answer). A
 * tracked write inside another adds its missions to the outer one's too.
 */
export async function trackFinishedMissions<Result>(
  write: () => Promise<Result>,
): Promise<{ finished: OnboardingMissionKey[]; result: Result }> {
  const outer = finishedInWrite.getStore();
  const finished = new Set<OnboardingMissionKey>();
  const result = await finishedInWrite.run(finished, write);

  finished.forEach((key) => outer?.add(key));
  return { finished: [...finished], result };
}

/**
 * Internal: runs an activity so the missions it answers with include every one any settlement in
 * it finished, a plan change it made in its own transaction included.
 */
export async function trackActivityMissions<Result>(write: () => Promise<Result>): Promise<Result> {
  const { result } = await trackFinishedMissions(write);
  return result;
}

/**
 * Internal: missions a write finished, counted only once `keep` is called, for a write that may still
 * be rolled back.
 */
export async function deferFinishedMissions(write: () => Promise<unknown>): Promise<() => void> {
  const finished = new Set<OnboardingMissionKey>();
  await finishedInWrite.run(finished, write);
  return () => noteFinishedMissions([...finished]);
}

/** Internal: missions a part of the tracked write that ran elsewhere, such as a workflow step, finished. */
export function noteFinishedMissions(keys: readonly OnboardingMissionKey[]): void {
  const tracked = finishedInWrite.getStore();
  keys.forEach((key) => tracked?.add(key));
}

/** The missions the tracked write around this call finished so far, or null outside one. */
export function readTrackedMissions(): OnboardingMissionKey[] | null {
  const tracked = finishedInWrite.getStore();
  return tracked ? [...tracked] : null;
}

/** Internal. Locks the learner's row; callers hold the learner lock first. */
export async function lockOnboardingMissions(
  tx: TransactionClient,
  userId: string,
): Promise<LockedRecord | null> {
  const [row] = (
    await tx.execute<LockedRecord>(sql`
    SELECT done, skipped, resolved_at AS "resolvedAt" FROM onboarding_missions
    WHERE user_id = ${userId}::uuid FOR UPDATE
  `)
  ).rows;

  return row ?? null;
}

/** Internal. Writes the record's change and stamps the end once every mission is done or skipped. */
export async function saveOnboardingMissions(
  tx: TransactionClient,
  { before, record, userId }: { before: LockedRecord; record: MissionRecord; userId: string },
): Promise<OnboardingSettlement> {
  const missing = await loadMissingSteps(tx, userId);
  const earlier = toMissionStates({ missing, record: before });
  const after = toMissionStates({ missing, record });
  const resolved = isResolved(after);
  const finished = listFinishedMissions({ after, before: earlier });
  const done = [...new Set([...record.done, ...finished])];

  const changed =
    resolved ||
    done.length !== before.done.length ||
    !isDeepStrictEqual(record.skipped, before.skipped);

  if (changed) {
    foundRow(
      await tx
        .update(tables.onboardingMissions)
        .set({ done, ...(resolved && { resolvedAt: new Date() }), skipped: [...record.skipped] })
        .where(eq(tables.onboardingMissions.userId, userId))
        .returning({ userId: tables.onboardingMissions.userId }),
    );
  }

  const tracked = finishedInWrite.getStore();

  finished.forEach((key) => tracked?.add(key));
  return { finished };
}

/**
 * Internal. The one writer of earned steps: it reads the learner's facts again and keeps every
 * step they show, so no caller names a step. Call it in the transaction of a write that can
 * complete one, after that write and its learner lock.
 */
export async function settleOnboardingMissions(
  tx: TransactionClient,
  { userId }: { userId: string },
): Promise<OnboardingSettlement> {
  const before = await lockOnboardingMissions(tx, userId);

  if (!before || before.resolvedAt) {
    return NOTHING_FINISHED;
  }

  const earned = await loadEarnedSteps(tx, userId);
  const done = [...new Set([...before.done, ...earned])];

  return saveOnboardingMissions(tx, { before, record: { done, skipped: before.skipped }, userId });
}

/**
 * Internal. Starts the missions with the account's first study goals, in the transaction that saves
 * them, and credits what the learner already did. An account that had a study goal before keeps
 * daily missions.
 */
export async function enrollOnboardingMissions(
  tx: TransactionClient,
  { goalIds, userId }: { goalIds: readonly string[]; userId: string },
): Promise<OnboardingSettlement> {
  const earlierGoals = await tx.$count(
    tables.goals,
    matching.goals({ id: { notIn: [...goalIds] }, kind: { ne: "explain" }, userId }),
  );

  if (earlierGoals === 0) {
    await tx.insert(tables.onboardingMissions).values([{ userId }]).onConflictDoNothing();
  }

  return settleOnboardingMissions(tx, { userId });
}

/**
 * Internal. Settles in its own write under the learner's lock, for a write whose transaction is
 * out of reach. A retry finds nothing new, so only the first finish reports a mission finished.
 */
export async function settleLearnerOnboardingMissions({
  userId,
}: {
  userId: string;
}): Promise<OnboardingSettlement> {
  const enrolled = await db.query.onboardingMissions.findFirst({
    columns: { resolvedAt: true },
    where: { userId },
  });

  if (!enrolled || enrolled.resolvedAt) {
    return NOTHING_FINISHED;
  }

  return writeLearnerChange({ userId }, (tx) => settleOnboardingMissions(tx, { userId }));
}
