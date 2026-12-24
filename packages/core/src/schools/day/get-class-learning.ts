import "server-only";
import { getSkillNameRows } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { seeClassLearning } from "./see-class-learning";

/** With the skills' names, which are the library's and read outside the school's records. */
export async function getClassLearning({ classSubjectId }: { classSubjectId: string }) {
  "use cache: private";

  const answer = await askSchool(seeClassLearning, { classSubjectId });

  if (answer.status !== "ready") {
    return null;
  }

  const { skillIds, ...learning } = answer.data;
  const rows = await getSkillNameRows(skillIds);
  const names = new Map(rows.map(({ id, name }) => [id, name]));
  return { ...learning, skills: skillIds.map((id) => ({ id, name: names.get(id) ?? "" })) };
}

export type ClassLearningView = NonNullable<Awaited<ReturnType<typeof getClassLearning>>>;
