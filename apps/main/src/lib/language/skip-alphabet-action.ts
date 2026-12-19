"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { skipAlphabetIntro } from "@zoonk/core/language/alphabet/skip-alphabet-intro";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

const goalIdSchema = uuidSchema();

export async function skipAlphabetAction(goalId: unknown): Promise<boolean> {
  const parsed = goalIdSchema.safeParse(goalId);

  if (!parsed.success) {
    await logRefusedInput("skipAlphabetAction", parsed.error);
    return false;
  }

  const result = await skipAlphabetIntro(parsed.data);

  return result.status === "skipped";
}
