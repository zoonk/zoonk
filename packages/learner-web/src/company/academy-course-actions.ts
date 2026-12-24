"use server";

import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { postAsLearner } from "../lib/api/learner-api";
import { isBotGuest } from "../lib/bot/is-bot-guest";
import { logRefusedInput } from "../lib/refused-input";
import { type PlanOutcome, readPlanOutcome } from "./plan-outcome";

const startSchema = z.object({
  companySlug: z.string(),
  courseId: uuidSchema(),
  language: z.enum(SUPPORTED_LOCALES),
  timeZone: z.string(),
});

/** Starts a course on a company's page, which writes its lessons, so a bot is turned away. */
export async function startAcademyCourseAction(
  input: Unchecked<z.input<typeof startSchema>>,
): Promise<PlanOutcome> {
  const parsed = startSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("startAcademyCourseAction", parsed.error);
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { reason: "signUpRequired", status: "limitReached" };
  }

  const { companySlug, courseId, language, timeZone } = parsed.data;

  return readPlanOutcome(
    await postAsLearner({
      body: { language, timeZone },
      path: `/v1/brands/${encodeURIComponent(companySlug)}/courses/${courseId}/goals`,
    }),
  );
}
