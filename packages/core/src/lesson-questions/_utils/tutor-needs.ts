import "server-only";
import { type LearnerNeeds } from "@zoonk/ai/tasks/tutor/learner-needs";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type AddressForm } from "@zoonk/db/enums";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { readLessonPreferences } from "../../profile/sayings/_utils/lesson-lens";

/**
 * The newest sayings that reach the goal the question was asked in (`goalId`), oldest first, word
 * for word: the conversation the learner set them in, whichever goal is open now. `personal` is set
 * whenever anything here would shape the answer. It leaves out the address form: a shared answer is
 * written neutral instead. On a company's site, only what they said in that goal counts: their
 * health and how they like to learn were told to Zoonk.
 */
export async function getTutorNeeds({
  client = prisma,
  goalId,
  learner: { organizationId, userId },
}: {
  client?: TransactionClient;
  goalId: string | null;
  learner: LearnerScope;
}): Promise<{ addressForm: AddressForm | null; needs: LearnerNeeds; personal: boolean }> {
  const [profile, conditions, latestSayings] = await Promise.all([
    client.orm.public.UserLearningProfile.where({ userId }).first(),
    organizationId
      ? []
      : client.orm.public.LearnerCondition.where({ userId })
          .orderBy((row) => row.condition.asc())
          .all(),
    readLessonPreferences({ client, goalId, organizationId, userId }),
  ]);

  const needs = {
    note: conditions.find(({ condition }) => condition === "other")?.note ?? null,
    sayings: latestSayings.map(({ text }) => text),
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
