import "server-only";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { takeTry } from "../access/daily-tries";
import { type SchoolsDb } from "../access/in-schools";
import { runSchoolCapability } from "../access/run-school-capability";
import { type SchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { askForSchool } from "./ask-for-school";
import { type StudentTool, type TeacherTool, mayTeacherUseAi, mayUseAi } from "./may-use-ai";
import { seeAiHelp } from "./see-ai-help";

type AskedOf = {
  /** One of theirs, for anything but help in a lesson. */
  tool?: StudentTool;
  workId: string;
};

/** Answers of one student's lessons judged or explained in a day, many times what a long evening needs. */
const MOST_HELP_A_DAY = 200;

/** Null for work that isn't theirs, which every caller treats like AI being off. */
async function seeHelp(sent: AskedOf) {
  const outcome = await runSchoolCapability({ capability: seeAiHelp, sent });
  return outcome.status === "ready" ? seeAiHelp.output.parse(outcome.data) : null;
}

/** Reading aloud and photos have a day's limit of their own. */
async function hasHelpToday({
  personId,
  tool,
}: Pick<AskedOf, "tool"> & { personId: string }): Promise<boolean> {
  return (
    tool !== undefined ||
    (await takeTry({ key: `school-lesson-help:${personId}`, limit: MOST_HELP_A_DAY })) !== null
  );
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
  whenOver,
  workId,
}: AskedOf & {
  ask: (school: { schoolId: string }) => Promise<Result>;
  /** What's owed all the same when only the money or the day's limit says no, such as a look for danger. */
  whenOver?: (school: { schoolId: string }) => Promise<void>;
}): Promise<Result | null> {
  const seen = await seeHelp({ tool, workId });

  if (!seen?.isOn && !seen?.isOver) {
    return null;
  }

  const { isOn, schoolId, startedAt } = seen;
  const asked = { isAsked: false };

  const { data, error } = await safeAsync(async () => {
    const answer =
      isOn && (await hasHelpToday({ ...seen, tool }))
        ? await askForSchool({
            allows: "student",
            ask: () => {
              asked.isAsked = true;
              return ask({ schoolId });
            },
            schoolId,
            startedAt,
          })
        : null;

    if (!asked.isAsked) {
      await whenOver?.({ schoolId });
    }

    return answer;
  });

  if (error) {
    reportFailure("A model couldn't help with a student's work", { error: withoutPayload(error) });
    return null;
  }

  return (await seeHelp({ tool, workId }))?.isOn ? data : null;
}

type Owed<Result> = {
  ask: () => Promise<Result>;
  enrollmentId: string;
  /** A look for a student in danger, which is never refused for money. */
  isSafety?: boolean;
  schoolId: string;
  /** When what it's part of began. */
  startedAt?: Date | null;
};

/** The gate is asked right before, and again after, so what came back after a family's no is kept nowhere. */
async function askWhileAllowed<Result>({
  may,
  schoolId,
  ...asked
}: Pick<Owed<Result>, "ask" | "isSafety" | "schoolId" | "startedAt"> & {
  may: (input: { db: SchoolsDb; school: SchoolFacts }) => Promise<boolean>;
}): Promise<Result | null> {
  if (!(await workInSchool(schoolId, may))) {
    return null;
  }

  const answer = await askForSchool({ allows: "student", schoolId, ...asked });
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
  const { isSafety, startedAt } = asked;

  return askWhileAllowed({
    ...asked,
    may: ({ db, school }) =>
      mayTeacherUseAi({ db, enrollmentId, isSafety, school, startedAt, tool }),
  });
}

/** For what a student's own use still owes once they're gone, by the same gate as theirs. */
export function askForStudentLater<Result>({
  enrollmentId,
  ...asked
}: Owed<Result>): Promise<Result | null> {
  const { isSafety, startedAt } = asked;

  return askWhileAllowed({
    ...asked,
    may: ({ db, school }) =>
      mayUseAi({ db, enrollmentId, isSafety, now: new Date(), school, startedAt }),
  });
}
