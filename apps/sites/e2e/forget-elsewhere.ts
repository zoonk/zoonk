import { type Filter, db, eq, matching, tables } from "@zoonk/db";

const OWN_TABLES = [
  tables.attempts,
  tables.certificates,
  tables.dailyProgress,
  tables.languageSkillLevels,
  tables.learnerSayings,
  tables.learnerSkills,
  tables.learnerSources,
  tables.learnerWords,
  tables.memoryFacts,
  tables.milestones,
  tables.mistakes,
  tables.onboardingMissions,
  tables.pronunciationReviews,
  tables.spokenTakes,
  tables.usageRecords,
  tables.userProgress,
];

/**
 * Removes everything someone did outside one goal, as if they had only ever studied there. Answers
 * are cached by person, so it runs before the first read.
 */
export async function forgetElsewhere({ goalId, userId }: { goalId: string; userId: string }) {
  const elsewhere = {
    OR: [{ goalId: { ne: goalId } }, { goalId: { isNull: true } }],
    userId,
  } satisfies Filter<"learningEvents">;

  await db.transaction(async (tx) => {
    await tx.delete(tables.goals).where(matching.goals({ id: { ne: goalId }, userId }));

    for (const table of OWN_TABLES) {
      // oxlint-disable-next-line no-await-in-loop -- One connection runs a transaction's statements in turn.
      await tx.delete(table).where(eq(table.userId, userId));
    }

    await tx.delete(tables.learningEvents).where(matching.learningEvents(elsewhere));

    await tx
      .delete(tables.onboardingDrafts)
      .where(matching.onboardingDrafts({ organizationId: { isNull: true }, userId }));

    await tx
      .delete(tables.savedLessons)
      .where(matching.savedLessons({ goalId: { ne: goalId }, userId }));

    await tx.delete(tables.sources).where(eq(tables.sources.ownerId, userId));
    await tx.delete(tables.subscriptions).where(eq(tables.subscriptions.referenceId, userId));

    await tx
      .update(tables.userLearningProfiles)
      .set({ homeCountry: null })
      .where(eq(tables.userLearningProfiles.userId, userId));
  });
}
