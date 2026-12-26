import "server-only";
import { matching, tables } from "@zoonk/db";
import { checkOpen } from "../access/check-open";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { listWholePerson } from "../people/person-ids";
import { limitAiHelp } from "../places/ai-help";
import { type AiHelp, type Grade } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { type AiTool } from "../schools/school-settings";
import { isAiToolOn } from "./ai-tools";

/**
 * What a child does with a model is the child's own use, and what a teacher does with one is the teacher's.
 * Help in a lesson, reading aloud to it and turning a photo of their page into words are the child's
 * (`mayUseAi`). The first read of a text already handed in and drafts of comments are the teacher's
 * (`mayTeacherUseAi`).
 */
export const STUDENT_TOOLS = ["handwriting", "readAloud"] as const satisfies readonly AiTool[];
export type StudentTool = (typeof STUDENT_TOOLS)[number];
export type TeacherTool = Exclude<AiTool, StudentTool | "messages" | "plansAndTests" | "questions">;

/** `SchoolConsent.purpose` for a family's word on AI. */
export const AI_CONSENT = "ai";

/**
 * A no, until it's taken back, or a yes taken back. Silence is neither: the school answers for turning it on.
 * One said about any record that was joined with this child's counts too.
 */
export async function familySaidNo(db: SchoolsDb, personId: string): Promise<boolean> {
  const consents = await db.query.schoolConsents.findMany({
    where: { personId: { in: await listWholePerson(db, personId) }, purpose: AI_CONSENT },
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
  const open = await db.$count(
    tables.classSessions,
    matching.classSessions({ classSubject: { classId }, openUntil: { gt: now } }),
  );

  return open > 0;
}

type Asked = { db: SchoolsDb; enrollmentId: string; school: SchoolFacts };

/** The student's grade, in a year that's open and a school that keeps records. */
async function findGrade({ db, enrollmentId, school }: Asked) {
  const enrollment = await db.query.enrollments.findFirst({
    where: { id: enrollmentId },
    with: { schoolClass: { with: { year: { columns: { rules: true, state: true } } } } },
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
 * Whether a teacher may have a model read this student's work or results, asked at the moment it would: the
 * school's plan, the tool's switch, a year that's open and the family's no. What a place limits by grade is a
 * student's own use, and never this.
 */
export async function mayTeacherUseAi({
  tool,
  ...asked
}: Asked & { tool: TeacherTool }): Promise<boolean> {
  const { school } = asked;
  const work = { action: "change", area: "work", audiences: ["staff"] } as const;
  const isOn = checkOpen(school, work) === "open" && isAiToolOn(school.settings, tool);
  const found = isOn ? await findGrade(asked) : null;
  return found !== null && !(await familySaidNo(asked.db, found.personId));
}

type Rules = Pick<SchoolFacts, "place" | "settings">;

/** What the school chose for a grade, never past what its place allows today. */
function getHelp({ grade, school }: { grade: Grade; school: Rules }): AiHelp {
  const asked = school.settings.ai[grade.key];
  return asked ? limitAiHelp({ asked, code: school.place, grade }).help : "off";
}

/** Whether anyone in these grades could use a tool of theirs, at some moment. For what a teacher is offered to give. */
export function isToolForGrades({
  grades,
  school,
  tool,
}: {
  grades: readonly Grade[];
  school: Rules;
  tool: StudentTool;
}): boolean {
  return (
    isAiToolOn(school.settings, tool) &&
    grades.some((grade) => getHelp({ grade, school }) !== "off")
  );
}

/**
 * Whether a model may hear about this student right now. Decided from what's saved and from today's law,
 * never from what a caller says: off unless the school turned it on for the grade and its year is open, never past what the
 * place allows, not at all once the family said no, and for "with the teacher" only while one has the class
 * open. A `tool` of theirs has to be on besides.
 */
export async function mayUseAi({
  db,
  enrollmentId,
  now,
  school,
  tool,
}: Asked & { now: Date; tool?: StudentTool }): Promise<boolean> {
  const isOn = !tool || isAiToolOn(school.settings, tool);
  const found = isOn ? await findGrade({ db, enrollmentId, school }) : null;

  if (!found) {
    return false;
  }

  const { classId, grade, personId } = found;
  const help = getHelp({ grade, school });

  if (help === "off" || (await familySaidNo(db, personId))) {
    return false;
  }

  return help === "on" || hasClassOpen({ classId, db, now });
}
