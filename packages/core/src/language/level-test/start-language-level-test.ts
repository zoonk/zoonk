import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { testEventContext, testStartRow, trackTestEvents } from "../../analytics/test-events";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readGoalDetails } from "../_utils/language-goal";
import { loadCurrentLanguageLevel } from "../levels/current-language-level";
import { type LanguagePair, findBankRow, readBank } from "./_utils/level-test-bank";
import { getLevelTestStart } from "./_utils/level-test-start-score";
import { levelTestDetailsWithProgress, readLevelTestProgress } from "./_utils/level-test-state";
import { getLanguageLevelTest } from "./get-language-level-test";
import { LANGUAGE_LEVEL_TEST_OFFER, type LevelTestProgress } from "./level-test-contract";
import { readLevelTestAttempts } from "./read-level-test-summary";

async function oweLevelTestPreparation({
  db,
  goalId,
  pair,
  userId,
}: {
  db: TransactionClient;
  goalId: string;
  pair: LanguagePair;
  userId: string;
}) {
  const bank = readBank(await findBankRow(pair, db));
  const levelTestBank = bank?.confirmations === undefined ? pair : undefined;

  await oweFollowUps({
    db,
    followUps: levelTestBank
      ? [{ input: { goalId, pair: levelTestBank }, kind: "prepareLevelTestBank" }]
      : [],
    userId,
  });
}

export async function startLanguageLevelTest({ goalId }: { goalId: string }) {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;
  const { language, targetLanguage } = goal;

  if (goal.kind !== "language" || !targetLanguage) {
    return { status: "notLanguage" } as const;
  }

  const selected = await writeLearnerChange({ userId }, async (db) => {
    const current = foundRow(await db.query.goals.findFirst({ where: { id: goalId, userId } }));
    const { attempt } = readLevelTestAttempts(current);

    if (attempt?.attemptId && !attempt.result) {
      return unchanged({ attemptId: attempt.attemptId, opened: false as const });
    }

    const legacy = readLevelTestProgress(current);
    const level = await loadCurrentLanguageLevel(current, { db });

    const start = getLevelTestStart(level ?? readGoalDetails(current).level);

    const continueOnboarding =
      !attempt && !legacy.result && !legacy.placement && legacy.answers.length > 0;

    const fresh: LevelTestProgress = {
      answers: [],
      counted: 0,
      sortsOptions: true,
      speaking: null,
      ...start,
    };

    const id = randomUUID();

    const progress: LevelTestProgress = {
      ...(continueOnboarding ? legacy : fresh),
      attemptId: id,
      startedAt: (continueOnboarding && legacy.startedAt) || new Date().toISOString(),
    };

    const details = levelTestDetailsWithProgress(current, progress);

    foundRow(
      await db
        .update(tables.goals)
        .set({
          details: {
            ...details,
            levelTest: {
              ...details.levelTest,
              ...(attempt?.result && { completedAttempt: attempt }),
            },
          },
        })
        .where(eq(tables.goals.id, goalId))
        .returning({ id: tables.goals.id }),
    );

    await oweLevelTestPreparation({ db, goalId, pair: { language, targetLanguage }, userId });

    return { attemptId: id, opened: true as const, resumed: continueOnboarding };
  });

  if (!selected) {
    return { status: "invalid" } as const;
  }

  const { attemptId, opened } = selected;

  if (opened) {
    revalidateCacheTags([getGoalsCacheTag(userId)]);

    trackTestEvents(goal, [
      {
        name: "Test Started",
        properties: {
          ...testEventContext(goal, {
            attemptId,
            questions: LANGUAGE_LEVEL_TEST_OFFER.total,
            test: "language",
          }),
          resumed: selected.resumed,
          row: testStartRow(goal),
        },
      },
    ]);
  }

  return getLanguageLevelTest(goalId, attemptId);
}
