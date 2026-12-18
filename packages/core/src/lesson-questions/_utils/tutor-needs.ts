import "server-only";
import { type LearnerNeeds } from "@zoonk/ai/tasks/tutor/learner-needs";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type AddressForm } from "@zoonk/db/enums";

/**
 * The sayings that reach the learner's active goal, oldest first, word for word. `personal` is set
 * whenever anything here would shape the answer. It leaves out the address form: a shared answer is
 * written neutral instead.
 */
export async function getTutorNeeds({
  client = prisma,
  userId,
}: {
  client?: TransactionClient;
  userId: string;
}): Promise<{ addressForm: AddressForm | null; needs: LearnerNeeds; personal: boolean }> {
  const [profile, conditions] = await Promise.all([
    client.userLearningProfile.findUnique({ where: { userId } }),
    client.learnerCondition.findMany({ orderBy: { condition: "asc" }, where: { userId } }),
  ]);

  const sayings = await client.learnerSaying.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { text: true },
    where: {
      OR: [{ goalId: null }, ...(profile?.activeGoalId ? [{ goalId: profile.activeGoalId }] : [])],
      removedAt: null,
      userId,
    },
  });

  const needs = {
    note: conditions.find(({ condition }) => condition === "other")?.note ?? null,
    sayings: sayings.map(({ text }) => text),
    variants: conditions
      .filter(({ condition }) => condition !== "motor")
      .map(({ condition }) => condition),
  };

  return {
    addressForm: profile?.addressForm ?? null,
    needs,
    personal: needs.variants.length > 0 || needs.note !== null || needs.sayings.length > 0,
  };
}
