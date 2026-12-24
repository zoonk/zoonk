import "server-only";
import { runWithAiOpen } from "@zoonk/ai/ai-lock";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { runSchoolCapability } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { mayTeacherUseAi } from "./may-use-ai";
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

type ForTeacher<Result> = {
  ask: () => Promise<Result>;
  schoolId: string;
  /** What the school turned on. */
  tool: Parameters<typeof mayTeacherUseAi>[0]["tool"];
  workId: string;
};

/**
 * The same way out for what a teacher will read: a text, a page or a reading aloud a student handed in. It
 * asks what's saved now, so a school or a family that said no since then is heard. Whoever calls it already
 * checked the person, or has none. Null when it may not be asked. What the model threw is thrown.
 */
export async function askForTeacher<Result>({
  ask,
  schoolId,
  tool,
  workId,
}: ForTeacher<Result>): Promise<Result | null> {
  const isOn = await workInSchool(schoolId, async ({ db, school }) => {
    const work = await db.work.findUnique({ where: { id: workId } });

    return work !== null && mayTeacherUseAi({ db, enrollmentId: work.enrollmentId, school, tool });
  });

  return isOn ? runWithAiOpen({ allows: "student", schoolId }, ask) : null;
}
