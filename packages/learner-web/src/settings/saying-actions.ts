"use server";

import { addSaying } from "@zoonk/core/profile/sayings/add-saying";
import { editSaying, removeSaying } from "@zoonk/core/profile/sayings/change-saying";
import { sayingEditSchema, sayingInputSchema } from "@zoonk/core/profile/sayings/saying-contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { logRefusedInput } from "../lib/refused-input";

const editSchema = sayingEditSchema.extend({ id: uuidSchema() });

export async function addSayingAction(text: Unchecked<string>): Promise<boolean> {
  const parsed = sayingInputSchema.safeParse({ text });

  if (!parsed.success) {
    await logRefusedInput("addSayingAction", parsed.error);
    return false;
  }

  const result = await addSaying(parsed.data);
  return result.status === "saved";
}

export async function editSayingAction(
  input: Unchecked<{ id: string; text: string }>,
): Promise<boolean> {
  const parsed = editSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("editSayingAction", parsed.error);
    return false;
  }

  const { id, text } = parsed.data;
  const result = await editSaying({ id, input: { text } });
  return result.status === "saved";
}

export async function removeSayingAction(id: Unchecked<string>): Promise<boolean> {
  if (!isUuid(id)) {
    return false;
  }

  const result = await removeSaying({ id });
  return result.status === "saved";
}
