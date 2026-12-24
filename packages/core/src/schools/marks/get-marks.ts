import "server-only";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { nameCourse, nameCourses } from "../classes/name-courses";
import { seeCalmTime } from "./calm-time";
import { seeCouncil } from "./council";
import { seePapers } from "./papers";
import { seeReports } from "./reports";
import { seeGrades } from "./see-grades";
import { seeOwnTest } from "./see-own-test";
import { seeSharedMarks } from "./shared-marks";

export async function getGrades({ classSubjectId }: { classSubjectId: string }) {
  "use cache: private";

  const answer = await askSchool(seeGrades, { classSubjectId });
  return answer.status === "ready" ? { ...answer, data: await nameCourse(answer.data) } : answer;
}

/** With the skills' names, which are the library's and read outside the school's records. */
export async function getReports(asked: { classSubjectId: string; termKey: string | null }) {
  "use cache: private";

  const answer = await askSchool(seeReports, asked);

  if (answer.status !== "ready") {
    return answer;
  }

  const { data } = answer;

  const skillIds = data.students.flatMap(({ facts }) =>
    facts.flatMap((fact) => (fact.is === "skill" ? [fact.skillId] : [])),
  );

  const [named, skills] = await Promise.all([
    nameCourse(data),
    getSkillNameRows(toIdKey(skillIds)),
  ]);

  return {
    ...answer,
    data: { ...named, skills: Object.fromEntries(skills.map(({ id, name }) => [id, name])) },
  };
}

export type ClassReports = Extract<
  Awaited<ReturnType<typeof getReports>>,
  { status: "ready" }
>["data"];

export async function getPapers({ classId }: { classId: string }) {
  "use cache: private";

  const answer = await askSchool(seePapers, { classId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { facts } = answer.data;
  const subjects = await nameCourses(facts.subjects);
  return { ...answer, data: { ...answer.data, facts: { ...facts, subjects } } };
}

export type ClassPapers = Extract<
  Awaited<ReturnType<typeof getPapers>>,
  { status: "ready" }
>["data"];

export async function getCouncil({ classId }: { classId: string }) {
  "use cache: private";

  return askSchool(seeCouncil, { classId });
}

export async function getSharedMarks({ personId }: { personId: string }) {
  "use cache: private";

  const answer = await askSchool(seeSharedMarks, { personId });

  if (answer.status !== "ready" || !answer.data) {
    return answer;
  }

  const { paper, terms, ...shared } = answer.data;

  const [subjects, named] = await Promise.all([
    nameCourses(paper.subjects),
    Promise.all(
      terms.map(async (term) => ({ ...term, subjects: await nameCourses(term.subjects) })),
    ),
  ]);

  return { ...answer, data: { ...shared, paper: { ...paper, subjects }, terms: named } };
}

export async function getOwnTest({ assignmentId }: { assignmentId: string }) {
  "use cache: private";

  return askSchool(seeOwnTest, { assignmentId });
}

export async function getCalmTime({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeCalmTime, { schoolId });
}
