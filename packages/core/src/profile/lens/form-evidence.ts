import { LENS_FORMS, type LensForm } from "@zoonk/ai/tasks/profile/lens-catalog";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type GoalLensView } from "./lens-contract";

const evidence = z.array(z.object({ form: z.enum(LENS_FORMS), lessonId: uuidSchema() }));
const REPEATED = 2;

export function preferredForms({
  forms,
  memoryEnabled,
  history,
}: {
  forms: GoalLensView["forms"];
  memoryEnabled: boolean;
  history: unknown;
}): GoalLensView["forms"] {
  if (!memoryEnabled || forms.some((entry) => entry.stance === "lead")) {
    return forms;
  }

  const picks = evidence.safeParse(history).data ?? [];
  const form = picks[0]?.form;

  if (
    !form ||
    picks.length < REPEATED ||
    !picks.every((pick) => pick.form === form) ||
    forms.some((entry) => entry.value === form)
  ) {
    return forms;
  }

  return [{ basis: { kind: "evidence" }, stance: "lead", value: form }, ...forms];
}

export async function recordFormPick({
  form,
  lessonId,
  goalId,
  userId,
}: {
  form: LensForm;
  lessonId: string;
  goalId: string;
  userId: string;
}) {
  const changed = await writeLearnerChange({ userId }, async (tx) => {
    const [profile, row] = await Promise.all([
      tx.userLearningProfile.findUnique({ select: { memoryEnabled: true }, where: { userId } }),
      tx.goalLens.findFirst({ select: { formEvidence: true }, where: { goalId, userId } }),
    ]);

    if (profile?.memoryEnabled === false) {
      return unchanged(false);
    }

    const previous = evidence.safeParse(row?.formEvidence).data ?? [];

    if (previous[0]?.form === form && previous[0].lessonId === lessonId) {
      return unchanged(false);
    }

    const formEvidence = [
      { form, lessonId },
      ...previous.filter((pick) => pick.lessonId !== lessonId),
    ].slice(0, REPEATED);

    await tx.goalLens.upsert({
      create: { formEvidence, goalId, userId },
      update: { formEvidence },
      where: { goalId },
    });

    return true;
  });

  if (changed) {
    revalidateCacheTags([getLearningProfileCacheTag(userId)]);
  }
}
