"use server";

import { addAreaPracticeBlock } from "@zoonk/core/sessions/add-area-practice-block";
import { type StudyBlockOpening } from "@zoonk/core/sessions/block-opening-contract";
import { areaPracticeInputSchema } from "@zoonk/core/sessions/contract";
import { type AreaPracticeOutcome } from "@zoonk/learn/chapter/chapter-screen";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { logRefusedInput } from "../refused-input";

type PracticeBlockResult =
  | { destination: StudyBlockOpening; outcome: "started" }
  | { outcome: Exclude<AreaPracticeOutcome, "started"> };

export async function practiceAreaAction(
  goalId: Unchecked<string>,
  input: Unchecked<{ areaId: string; timeZone: string }>,
): Promise<PracticeBlockResult> {
  const parsed = areaPracticeInputSchema.safeParse(input);

  if (!parsed.success || !isUuid(goalId)) {
    await logRefusedInput("practiceAreaAction", parsed.error);
    return { outcome: "failed" };
  }

  const { data: added, error } = await safeAsync(() =>
    addAreaPracticeBlock({ goalId, input: parsed.data }),
  );

  if (error) {
    reportFailure("Failed to add practice", { error, key: "practiceAreaAction" });
    return { outcome: "failed" };
  }

  if (added.status === "ready") {
    return {
      destination: { blockId: added.block.id, kind: "session", sessionId: added.sessionId },
      outcome: "started",
    };
  }

  return { outcome: added.status === "nothingToPractice" ? "nothingToPractice" : "failed" };
}
