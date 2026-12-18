import "server-only";
import { type LearnerNeeds } from "@zoonk/ai/tasks/tutor/learner-needs";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type AddressForm } from "@zoonk/db/enums";
import { MAX_SAYINGS_IN_PROMPT } from "../../profile/sayings/saying-contract";

/**
 * The newest sayings that reach the goal the question was asked in (`goalId`), oldest first, word
 * for word: the conversation the learner set them in, whichever goal is open now. `personal` is set
 * whenever anything here would shape the answer. It leaves out the address form: a shared answer is
 * written neutral instead.
 */
export async function getTutorNeeds({
  client = prisma,
  goalId,
  userId,
}: {
  client?: TransactionClient;
  goalId: string | null;
  userId: string;
}): Promise<{ addressForm: AddressForm | null; needs: LearnerNeeds; personal: boolean }> {
  const [profile, conditions] = await Promise.all([
    client.userLearningProfile.findUnique({ where: { userId } }),
    client.learnerCondition.findMany({ orderBy: { condition: "asc" }, where: { userId } }),
  ]);

  const latestSayings = await client.learnerSaying.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { text: true },
    take: MAX_SAYINGS_IN_PROMPT,
    where: { OR: [{ goalId: null }, ...(goalId ? [{ goalId }] : [])], removedAt: null, userId },
  });

  const needs = {
    note: conditions.find(({ condition }) => condition === "other")?.note ?? null,
    sayings: latestSayings.map(({ text }) => text).toReversed(),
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
