import { type UserLearningProfile, prisma } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

type LearningProfileAttrs = FixtureAttrs<UserLearningProfile> & Pick<UserLearningProfile, "userId">;

export async function learningProfileFixture(attrs: LearningProfileAttrs) {
  const { userId, ...data } = attrs;

  return prisma.orm.public.UserLearningProfile.upsert({
    conflictOn: ["userId"],
    create: { ...data, userId },
    update: data,
  });
}
