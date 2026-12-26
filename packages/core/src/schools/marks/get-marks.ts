import "server-only";
import { type z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { seeCalmTime } from "./calm-time";
import { seeCouncil } from "./council";
import { type PackedGrades, packGrades } from "./pack-grades";
import { seePapers } from "./papers";
import { seeReports } from "./reports";
import { seeGrades } from "./see-grades";
import { seeOwnTest } from "./see-own-test";
import { seeSharedMarks } from "./shared-marks";
import { seeSkillsToGrade } from "./skill-columns";

export async function getGrades({
  classSubjectId,
}: {
  classSubjectId: string;
}): Promise<SchoolAnswer<PackedGrades>> {
  "use cache: private";

  const answer = await askSchool(seeGrades, { classSubjectId });
  return answer.status === "ready" ? { ...answer, data: packGrades(answer.data) } : answer;
}

export async function getReports(asked: { classSubjectId: string; termKey: string | null }) {
  "use cache: private";

  return askSchool(seeReports, asked);
}

export type ClassReports = z.output<typeof seeReports.output>;

export async function getPapers({ classId }: { classId: string }) {
  "use cache: private";

  return askSchool(seePapers, { classId });
}

export type ClassPapers = z.output<typeof seePapers.output>;

export async function getCouncil({ classId }: { classId: string }) {
  "use cache: private";

  return askSchool(seeCouncil, { classId });
}

export async function getSharedMarks({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeSharedMarks, { personId });
}

export async function getOwnTest(asked: { assignmentId: string; personId: string }) {
  "use cache: private";

  return askSchool(seeOwnTest, asked);
}

export async function getCalmTime({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeCalmTime, { schoolId });
}

export async function getSkillsToGrade({ classSubjectId }: { classSubjectId: string }) {
  "use cache: private";

  return askSchool(seeSkillsToGrade, { classSubjectId });
}

export type SkillToGrade = z.output<typeof seeSkillsToGrade.output>["skills"][number];
