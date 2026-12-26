import { reportFromWorkflow } from "../_shared/workflow-report";
import { drawLessonIconStep, failLessonIconStep } from "../marks/steps/lesson-marks-steps";

/** Null when it couldn't be drawn: a failed name is never drawn again, so nothing waits for it. */
export async function drawIcon({
  analytics,
  claim: { iconId, need },
}: {
  analytics: Parameters<typeof drawLessonIconStep>[0]["analytics"];
  claim: Pick<Parameters<typeof drawLessonIconStep>[0], "iconId" | "need">;
}): Promise<{ iconId: string | null; name: string }> {
  try {
    await drawLessonIconStep({ analytics, iconId, need });
    return { iconId, name: need.name };
  } catch (error) {
    await Promise.all([
      failLessonIconStep(iconId),
      reportFromWorkflow("Drawing a lesson icon failed", { error }),
    ]);

    return { iconId: null, name: need.name };
  }
}
