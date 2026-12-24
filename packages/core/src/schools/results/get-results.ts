import "server-only";
import { cacheTag } from "next/cache";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { type Measure, seeResults } from "./see-results";
import { seeResultSkills, seeStuckStudents } from "./see-skills";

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

  cacheTag(getSchoolTag({ area: "work", schoolId: asked.schoolId }));
  return askSchool(seeResultSkills, asked);
}

export async function getStuckStudents(asked: AskedSquare & { skillId: string }) {
  "use cache: private";

  cacheTag(getSchoolTag({ area: "work", schoolId: asked.schoolId }));
  return askSchool(seeStuckStudents, asked);
}
