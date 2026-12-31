import { reportFromWorkflow } from "../_shared/workflow-report";
import { drawLessonIconStep, releaseLessonIconStep } from "../marks/steps/lesson-marks-steps";

/** Null when it wasn't drawn, so nothing waits for it. */
export async function drawIcon({
  analytics,
  claim: { iconId, need },
}: {
  analytics: Parameters<typeof drawLessonIconStep>[0]["analytics"];
  claim: Pick<Parameters<typeof drawLessonIconStep>[0], "iconId" | "need">;
}): Promise<{ iconId: string | null; name: string }> {
  try {
    const isDrawn = await drawLessonIconStep({ analytics, iconId, need });
    return { iconId: isDrawn ? iconId : null, name: need.name };
  } catch (error) {
    await Promise.all([
      releaseLessonIconStep(iconId),
      reportFromWorkflow("Drawing a lesson icon failed", { error }),
    ]);

    return { iconId: null, name: need.name };
  }
}
