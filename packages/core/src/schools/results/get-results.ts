import "server-only";
import { cacheTag } from "next/cache";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { seeClassReport, seeReportSkill } from "./see-class-report";
import { listQuestionShares } from "./see-question-shares";
import { type Measure, seeResults } from "./see-results";
import { seeResultSkills, seeStuckStudents } from "./see-skills";
import { seeTownResults } from "./see-town";
import { seeTownSquare } from "./see-town-square";
import { seeTownUse, seeTownUseSquare, seeUse, seeUseSquare } from "./see-use";

export type AskedSquare = {
  gradeKey: string;
  schoolId: string;
  subjectKey: string;
  termKey: string | null;
};

/** It's made of what teachers close and what students answer. */
export async function getResults({
  measure,
  schoolId,
  termKey,
}: {
  measure: Measure | null;
  schoolId: string;
  termKey: string | null;
}) {
  "use cache: private";

  cacheTag(
    getSchoolTag({ area: "marks", schoolId }),
    getSchoolTag({ area: "work", schoolId }),
    getSchoolTag({ area: "classes", schoolId }),
  );

  return askSchool(seeResults, { measure, schoolId, termKey });
}

export async function getResultSkills(asked: AskedSquare) {
  "use cache: private";

  cacheTag(
    getSchoolTag({ area: "marks", schoolId: asked.schoolId }),
    getSchoolTag({ area: "work", schoolId: asked.schoolId }),
  );

  return askSchool(seeResultSkills, asked);
}

export async function getStuckStudents(asked: AskedSquare & { skillId: string }) {
  "use cache: private";

  cacheTag(getSchoolTag({ area: "work", schoolId: asked.schoolId }));
  return askSchool(seeStuckStudents, asked);
}

/** `source` is a test the town gave, or `days`. */
export type AskedTown = { schoolId: string; source: string | null };

export async function getTownResults({
  insideId = null,
  schoolId,
  source,
}: AskedTown & {
  /** One of its schools, by itself. */
  insideId?: string | null;
}) {
  "use cache: private";

  return askSchool(seeTownResults, { insideId, schoolId, source });
}

export type AskedTownSquare = AskedTown & {
  gradeKey: string;
  /** One of its schools. */
  insideId: string | null;
  subjectKey: string;
};

export async function getTownSquare({
  gradeKey,
  insideId,
  schoolId,
  source,
  subjectKey,
}: AskedTownSquare) {
  "use cache: private";

  return askSchool(seeTownSquare, { gradeKey, insideId, schoolId, source, subjectKey });
}

/** `month` is its first day. */
export async function getUse(asked: { month: string | null; schoolId: string }) {
  "use cache: private";

  return askSchool(seeUse, asked);
}

export async function getTownUse(asked: {
  /** One of its schools, by itself. */
  insideId: string | null;
  month: string | null;
  schoolId: string;
}) {
  "use cache: private";

  return askSchool(seeTownUse, asked);
}

export type AskedUse = {
  gradeKey: string;
  isTown: boolean;
  month: string;
  schoolId: string;
  subjectKey: string;
};

/** One grade in one subject, by the classes of a school or the schools of a town. */
export async function getUseSquare({ isTown, ...asked }: AskedUse) {
  "use cache: private";

  return isTown ? askSchool(seeTownUseSquare, asked) : askSchool(seeUseSquare, asked);
}

export type AskedReport = {
  classId: string;
  /** One of the class's subjects, or every one of theirs. */
  subjectId: string | null;
  termKey: string | null;
};

export async function getClassReport(asked: AskedReport) {
  "use cache: private";

  return askSchool(seeClassReport, asked);
}

export async function getReportSkill(asked: AskedReport & { skillId: string }) {
  "use cache: private";

  return askSchool(seeReportSkill, asked);
}

/** By question. Empty while the test isn't over or for whoever has no results to see. */
export async function getQuestionShares(asked: {
  isTown: boolean;
  roundTestId: string;
  schoolId: string;
}): Promise<Record<string, number>> {
  "use cache: private";

  const answer = await askSchool(listQuestionShares, asked);
  return answer.status === "ready" ? answer.data.shares : {};
}
