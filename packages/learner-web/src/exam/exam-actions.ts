"use server";

import { examResultInputSchema } from "@zoonk/core/exams/results/exam-result-contract";
import { reportExamResult } from "@zoonk/core/exams/results/report-exam-result";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logRefusedInput } from "../lib/refused-input";

const goalIdSchema = uuidSchema();
const timeZoneSchema = z.string().refine(isValidTimeZone);

export async function reportExamResultAction(
  goalId: unknown,
  input: unknown,
  timeZone: unknown,
): Promise<boolean> {
  const id = goalIdSchema.safeParse(goalId);
  const body = examResultInputSchema.safeParse(input);
  const zone = timeZoneSchema.safeParse(timeZone);

  if (!id.success || !body.success || !zone.success) {
    await logRefusedInput("reportExamResultAction", id.error ?? body.error ?? zone.error);
    return false;
  }

  const result = await reportExamResult({ goalId: id.data, input: body.data, timeZone: zone.data });

  if (result.status !== "reported") {
    return false;
  }

  revalidatePath("/[lang]/exam", "page");
  return true;
}
