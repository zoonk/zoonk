"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { setLessonOrder } from "@zoonk/core/profile/lens/set-lesson-order";
import { addSaying } from "@zoonk/core/profile/sayings/add-saying";
import { editSaying, removeSaying } from "@zoonk/core/profile/sayings/change-saying";
import {
  lessonOrderInputSchema,
  sayingEditSchema,
  sayingInputSchema,
} from "@zoonk/core/profile/sayings/saying-contract";

export async function addSayingAction(text: string): Promise<boolean> {
  const parsed = sayingInputSchema.safeParse({ text });

  if (!parsed.success) {
    await logRefusedInput("addSayingAction", parsed.error);
    return false;
  }

  const result = await addSaying(parsed.data);
  return result.status === "saved";
}

export async function editSayingAction({
  id,
  text,
}: {
  id: string;
  text: string;
}): Promise<boolean> {
  const parsed = sayingEditSchema.safeParse({ text });

  if (!parsed.success) {
    await logRefusedInput("editSayingAction", parsed.error);
    return false;
  }

  const result = await editSaying({ id, input: parsed.data });
  return result.status === "saved";
}

export async function removeSayingAction(id: string): Promise<boolean> {
  const result = await removeSaying({ id });
  return result.status === "saved";
}

/** The learner's own pick of how a goal's lessons start, from settings or a lesson. */
export async function setLessonOrderAction({
  goalId,
  order,
}: {
  goalId: string;
  order: string;
}): Promise<boolean> {
  const parsed = lessonOrderInputSchema.safeParse({ order });

  if (!parsed.success) {
    await logRefusedInput("setLessonOrderAction", parsed.error);
    return false;
  }

  const result = await setLessonOrder({ goalId, order: parsed.data.order });
  return result.status === "saved";
}
