"use server";

import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { changeAiSettings } from "@zoonk/core/schools/ai/ai-settings";
import { changeHelpers } from "@zoonk/core/schools/safety/helper-settings";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function changeAiAction(
  input: Unchecked<z.input<typeof changeAiSettings.input>>,
): Promise<boolean> {
  const sent = changeAiSettings.input.safeParse(input);
  const answer = sent.success ? await changeSchool(changeAiSettings, sent.data) : null;
  return answer?.status === "ready";
}

/** `reason` is set when the school's own rules refused it. */
export async function changeHelpersAction(
  input: Unchecked<z.input<typeof changeHelpers.input>>,
): Promise<{ isSaved: boolean; reason: string | null }> {
  const sent = changeHelpers.input.safeParse(input);
  const answer = sent.success ? await changeSchool(changeHelpers, sent.data) : null;

  return {
    isSaved: answer?.status === "ready",
    reason: answer?.status === "refused" ? answer.reason : null,
  };
}
