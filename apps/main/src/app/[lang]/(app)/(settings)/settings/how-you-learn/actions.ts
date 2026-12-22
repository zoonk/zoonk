"use server";

import { addSaying } from "@zoonk/core/profile/sayings/add-saying";
import { editSaying, removeSaying } from "@zoonk/core/profile/sayings/change-saying";
import { sayingEditSchema, sayingInputSchema } from "@zoonk/core/profile/sayings/saying-contract";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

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
