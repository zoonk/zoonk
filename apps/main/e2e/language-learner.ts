import { db, foundRow, tables } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { RENTING_SCENARIO, languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";

export async function createLanguageLearner({ withSubscription = false } = {}) {
  const user = await createE2EUser(getBaseURL(), { withSubscription });
  const fixture = await languageGoalFixture({ userId: user.id });

  await learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id });

  return { ...fixture, user };
}

export function createPracticeCall(
  { goal, renting, user }: Awaited<ReturnType<typeof createLanguageLearner>>,
  { minutes = 1 } = {},
) {
  return db
    .insert(tables.languageConversations)
    .values({
      chapterId: renting.id,
      goalId: goal.id,
      kind: "practice",
      language: "pt",
      level: "A2",
      liveModel: "google/gemini-live-1",
      minutes,
      scenario: RENTING_SCENARIO,
      targetLanguage: "en",
      titleSnapshot: RENTING_SCENARIO.title,
      userId: user.id,
    })
    .returning()
    .then(foundRow);
}
