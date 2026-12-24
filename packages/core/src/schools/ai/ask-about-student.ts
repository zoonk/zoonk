import "server-only";
import { runWithAiOpen } from "@zoonk/ai/ai-lock";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type SchoolsDb } from "../access/in-schools";
import { runSchoolCapability } from "../access/run-school-capability";
import { type SchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { type StudentTool, type TeacherTool, mayTeacherUseAi, mayUseAi } from "./may-use-ai";
import { seeAiHelp } from "./see-ai-help";

type AskedOf = {
  /** One of theirs, for anything but help in a lesson. */
  tool?: StudentTool;
  workId: string;
};

/** The school, when a model may hear about this work at this moment. */
async function seeSchoolThatMay(sent: AskedOf): Promise<string | null> {
  const outcome = await runSchoolCapability({ capability: seeAiHelp, sent });

  if (outcome.status !== "ready") {
    return null;
  }

  const { isOn, schoolId } = seeAiHelp.output.parse(outcome.data);
  return isOn ? schoolId : null;
}

/**
 * The one way a model gets to hear about a student from what they do: `ask` runs with the lock open only if the
 * gate says yes for this work, and what came back is thrown away if it says no by then. Null when it's off or
 * the model gave nothing, which every caller treats the same: the lesson goes on without it. Never pass a name
 * into a prompt.
 */
export async function askAboutStudent<Result>({
  ask,
  tool,
  workId,
}: AskedOf & { ask: (school: { schoolId: string }) => Promise<Result> }): Promise<Result | null> {
  const schoolId = await seeSchoolThatMay({ tool, workId });

  if (!schoolId) {
    return null;
  }

  const { data, error } = await safeAsync(() =>
    runWithAiOpen({ allows: "student", schoolId }, () => ask({ schoolId })),
  );

  if (error) {
    reportFailure("A model couldn't help with a student's work", { error: withoutPayload(error) });
    return null;
  }

  return (await seeSchoolThatMay({ tool, workId })) ? data : null;
}

type Owed<Result> = { ask: () => Promise<Result>; enrollmentId: string; schoolId: string };

/** The gate is asked right before, and again after, so what came back after a family's no is kept nowhere. */
async function askWhileAllowed<Result>({
  ask,
  may,
  schoolId,
}: Pick<Owed<Result>, "ask" | "schoolId"> & {
  may: (input: { db: SchoolsDb; school: SchoolFacts }) => Promise<boolean>;
}): Promise<Result | null> {
  if (!(await workInSchool(schoolId, may))) {
    return null;
  }

  const answer = await runWithAiOpen({ allows: "student", schoolId }, ask);
  return (await workInSchool(schoolId, may)) ? answer : null;
}

/**
 * The same for something a teacher asked or will read, such as a draft of a report comment. Work that waited
 * asks here when it runs, so a plan that ended, a family's no or a switch turned off counts from that moment.
 * Null when it's off. Never pass a name into a prompt.
 */
export function askForTeacher<Result>({
  enrollmentId,
  tool,
  ...asked
}: Owed<Result> & { tool: TeacherTool }): Promise<Result | null> {
  return askWhileAllowed({
    ...asked,
    may: ({ db, school }) => mayTeacherUseAi({ db, enrollmentId, school, tool }),
  });
}

/** For what a student's own use still owes once they're gone, by the same gate as theirs. */
export function askForStudentLater<Result>({
  enrollmentId,
  ...asked
}: Owed<Result>): Promise<Result | null> {
  return askWhileAllowed({
    ...asked,
    may: ({ db, school }) => mayUseAi({ db, enrollmentId, now: new Date(), school }),
  });
}
