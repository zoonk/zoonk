import "server-only";
import { runWithAiOpen } from "@zoonk/ai/ai-lock";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { runSchoolCapability } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { mayTeacherUseAi } from "./may-use-ai";
import { seeAiHelp } from "./see-ai-help";

/**
 * The one way a model gets to hear about a student from what they do: `ask` runs with the lock open only if the gate, asked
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

/**
 * The same for something a teacher asked, such as a draft of a report comment. The gate is asked right before,
 * since a family's no or a switch turned off counts from that moment. Null when it's off. Never pass a
 * name into a prompt.
 */
export async function askForTeacher<Result>({
  ask,
  enrollmentId,
  schoolId,
  tool,
}: Pick<Parameters<typeof mayTeacherUseAi>[0], "enrollmentId" | "tool"> & {
  ask: () => Promise<Result>;
  schoolId: string;
}): Promise<Result | null> {
  const isOn = () =>
    workInSchool(schoolId, ({ db, school }) => mayTeacherUseAi({ db, enrollmentId, school, tool }));

  if (!(await isOn())) {
    return null;
  }

  const answer = await runWithAiOpen({ allows: "student", schoolId }, ask);

  // Asked again, so what came back after a family's no is kept nowhere.
  return (await isOn()) ? answer : null;
}
