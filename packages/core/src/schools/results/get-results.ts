import "server-only";
import { cacheTag } from "next/cache";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { listQuestionShares } from "./see-question-shares";
import { type Measure, seeResults } from "./see-results";
import { seeResultSkills, seeStuckStudents } from "./see-skills";
import { seeTownResults } from "./see-town";
import { seeTownSquare } from "./see-town-square";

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
