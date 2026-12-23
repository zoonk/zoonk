import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { limitAiHelp } from "../places/ai-help";
import { yearRulesSchema } from "../places/year-schema";

/** `SchoolConsent.purpose` for a family's word on AI. */
export const AI_CONSENT = "ai";

/** A no, until it's taken back, or a yes taken back. Silence is neither: the school answers for turning it on. */
async function familySaidNo(db: SchoolsDb, personId: string): Promise<boolean> {
  const consent = await db.schoolConsent.findUnique({
    where: { personPurpose: { personId, purpose: AI_CONSENT } },
  });

  return consent !== null && consent.answer === (consent.withdrawnAt !== null);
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
}: {
  db: SchoolsDb;
  enrollmentId: string;
  now: Date;
  school: SchoolFacts;
}): Promise<boolean> {
  const enrollment = await db.enrollment.findUnique({
    include: { schoolClass: { include: { year: { select: { rules: true, state: true } } } } },
    where: { id: enrollmentId },
  });

  const asked = enrollment && school.settings.ai[enrollment.gradeKey];

  if (!enrollment || !asked || !school.keepsRecords) {
    return false;
  }

  const { rules, state } = enrollment.schoolClass.year;

  if (state !== "open") {
    return false;
  }

  const { stages } = yearRulesSchema.parse(rules);

  const grade = stages
    .flatMap((stage) => stage.grades)
    .find(({ key }) => key === enrollment.gradeKey);

  const help = grade ? limitAiHelp({ asked, code: school.place, grade }).help : "off";

  if (help === "off" || (await familySaidNo(db, enrollment.personId))) {
    return false;
  }

  return help === "on" || hasClassOpen({ classId: enrollment.classId, db, now });
}
