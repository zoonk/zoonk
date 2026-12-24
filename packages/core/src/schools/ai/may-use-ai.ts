import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { listSamePersonIds } from "../people/person-ids";
import { limitAiHelp } from "../places/ai-help";
import { yearRulesSchema } from "../places/year-schema";
import { type AiTool } from "../schools/school-settings";
import { isAiToolOn } from "./ai-tools";

/** `SchoolConsent.purpose` for a family's word on AI. */
export const AI_CONSENT = "ai";

/**
 * A no, until it's taken back, or a yes taken back. Silence is neither: the school answers for turning it on.
 * One said about any record that was joined with this child's counts too.
 */
export async function familySaidNo(db: SchoolsDb, personId: string): Promise<boolean> {
  const consents = await db.schoolConsent.findMany({
    where: { personId: { in: await listSamePersonIds(db, personId) }, purpose: AI_CONSENT },
  });

  return consents.some(({ answer, withdrawnAt }) => answer === (withdrawnAt !== null));
}

async function hasClassOpen({
  classId,
  db,
  now,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
}): Promise<boolean> {
  const open = await db.classSession.count({
    where: { classSubject: { classId }, openUntil: { gt: now } },
  });

  return open > 0;
}

type Asked = { db: SchoolsDb; enrollmentId: string; school: SchoolFacts };

/** The student's grade, in a year that's open and a school that keeps records. */
async function findGrade({ db, enrollmentId, school }: Asked) {
  const enrollment = await db.enrollment.findUnique({
    include: { schoolClass: { include: { year: { select: { rules: true, state: true } } } } },
    where: { id: enrollmentId },
  });

  if (!enrollment || !school.keepsRecords || enrollment.schoolClass.year.state !== "open") {
    return null;
  }

  const { classId, gradeKey, personId, schoolClass } = enrollment;
  const { stages } = yearRulesSchema.parse(schoolClass.year.rules);

  const grade = stages.flatMap((stage) => stage.grades).find(({ key }) => key === gradeKey);
  return grade ? { classId, grade, personId } : null;
}

/**
 * Whether a teacher may have a model read this student's work or results, with one of the tools the school
 * turned on. What the country limits is a student's own use, and the family's no counts here too.
 */
export async function mayTeacherUseAi({
  tool,
  ...asked
}: Asked & { tool: Exclude<AiTool, "messages" | "plansAndTests"> }): Promise<boolean> {
  const found = isAiToolOn(asked.school.settings, tool) ? await findGrade(asked) : null;
  return found !== null && !(await familySaidNo(asked.db, found.personId));
}

/**
 * Whether a model may hear about this student right now. Decided from what's saved and from today's law,
 * never from what a caller says: off unless the school turned it on for the grade and its year is open, never past what the
 * place allows, not at all once the family said no, and for "with the teacher" only while one has the class
 * open.
 */
export async function mayUseAi({
  db,
  enrollmentId,
  now,
  school,
}: Asked & { now: Date }): Promise<boolean> {
  const found = await findGrade({ db, enrollmentId, school });
  const asked = found && school.settings.ai[found.grade.key];

  if (!found || !asked) {
    return false;
  }

  const { classId, grade, personId } = found;
  const { help } = limitAiHelp({ asked, code: school.place, grade });

  if (help === "off" || (await familySaidNo(db, personId))) {
    return false;
  }

  return help === "on" || hasClassOpen({ classId, db, now });
}
