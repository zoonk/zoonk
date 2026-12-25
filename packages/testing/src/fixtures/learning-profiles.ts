import { type UserLearningProfile, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

type LearningProfileAttrs = FixtureAttrs<UserLearningProfile> & Pick<UserLearningProfile, "userId">;

export async function learningProfileFixture(attrs: LearningProfileAttrs) {
  const { userId, ...data } = attrs;

  return db
    .insert(tables.userLearningProfiles)
    .values({ ...data, userId })
    .onConflictDoUpdate({ set: { ...data, userId }, target: tables.userLearningProfiles.userId })
    .returning()
    .then(foundRow);
}
