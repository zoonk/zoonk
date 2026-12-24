import "server-only";
import { runWithAiOpen } from "@zoonk/ai/ai-lock";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { runSchoolCapability } from "../access/run-school-capability";
import { seeAiHelp } from "./see-ai-help";

/**
 * The one way a model gets to hear about a student: `ask` runs with the lock open only if the gate, asked
 * now, says yes for this work. Null when it's off or the model gave nothing, which every caller treats the
 * same: the lesson goes on without it. Never pass a name into a prompt.
 */
export async function askAboutStudent<Result>({
  ask,
  workId,
}: {
  ask: (school: { schoolId: string }) => Promise<Result>;
  workId: string;
}): Promise<Result | null> {
  const outcome = await runSchoolCapability({ capability: seeAiHelp, sent: { workId } });

  if (outcome.status !== "ready") {
    return null;
  }

  const { isOn, schoolId } = seeAiHelp.output.parse(outcome.data);

  if (!isOn) {
    return null;
  }

  const { data, error } = await safeAsync(() =>
    runWithAiOpen({ allows: "student", schoolId }, () => ask({ schoolId })),
  );

  if (error) {
    reportFailure("A model couldn't help with a student's work", { error: withoutPayload(error) });
    return null;
  }

  return data;
}
