"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { followGoalTimeZone } from "@zoonk/core/learner/follow-goal-time-zone";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const followInputSchema = z.object({
  goalId: uuidSchema(),
  timeZone: z.string().refine(isValidTimeZone),
});

export async function followTimeZoneAction(input: { goalId: string; timeZone: string }) {
  const parsed = followInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("followTimeZoneAction", parsed.error);
    return;
  }

  const { error } = await safeAsync(() => followGoalTimeZone(parsed.data));

  if (error) {
    reportFailure("Failed to follow a learner's time zone", { error, key: "followTimeZoneAction" });
  }
}
