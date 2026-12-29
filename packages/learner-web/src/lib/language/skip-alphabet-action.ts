"use server";

import { skipReadingLessons } from "@zoonk/core/language/reading-lessons/skip-reading-lessons";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { revalidatePath } from "next/cache";
import { logRefusedInput } from "../refused-input";

const goalIdSchema = uuidSchema();

export async function skipAlphabetAction(goalId: unknown): Promise<boolean> {
  const parsed = goalIdSchema.safeParse(goalId);

  if (!parsed.success) {
    await logRefusedInput("skipAlphabetAction", parsed.error);
    return false;
  }

  const result = await skipReadingLessons(parsed.data);

  if (result.status !== "skipped") {
    return false;
  }

  revalidatePath("/[lang]/plan", "page");
  revalidatePath("/[lang]/today", "page");
  return true;
}
