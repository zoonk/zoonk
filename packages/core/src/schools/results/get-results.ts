import "server-only";
import { cacheTag } from "next/cache";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { nameCourses } from "../classes/name-courses";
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

  const answer = await askSchool(seeResults, { measure, schoolId, termKey });

  return answer.status === "ready" && answer.data
    ? { ...answer, data: { ...answer.data, subjects: await nameCourses(answer.data.subjects) } }
    : answer;
}

/** With the skills' names, which are the library's and read outside the school's records. */
export async function getResultSkills(asked: AskedSquare) {
  "use cache: private";

  cacheTag(getSchoolTag({ area: "work", schoolId: asked.schoolId }));
  const answer = await askSchool(seeResultSkills, asked);

  if (answer.status !== "ready") {
    return answer;
  }

  const rows = await getSkillNameRows(toIdKey(answer.data.skills.map(({ skillId }) => skillId)));
  const names = new Map(rows.map(({ id, name }) => [id, name]));

  return {
    ...answer,
    data: {
      ...answer.data,
      skills: answer.data.skills.flatMap((skill) => {
        const name = names.get(skill.skillId);
        return name ? [{ ...skill, name }] : [];
      }),
    },
  };
}

export async function getStuckStudents(asked: AskedSquare & { skillId: string }) {
  "use cache: private";

  cacheTag(getSchoolTag({ area: "work", schoolId: asked.schoolId }));
  return askSchool(seeStuckStudents, asked);
}
