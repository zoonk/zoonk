import "server-only";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { type TestToTake, seeTestToTake } from "./own-test";
import { type TestOnPaper, seeTestPaper } from "./see-paper";
import { type SeenTest, seeTest } from "./see-test";

export type TestPage = Omit<SeenTest, "skills"> & {
  skills: (SeenTest["skills"][number] & { name: string })[];
  /** By skill, for its questions. */
  skillNames: Record<string, string>;
};

/** A test with its skills by name. Null for one that isn't there. */
export async function getTest(assignmentId: string): Promise<SchoolAnswer<TestPage | null>> {
  "use cache: private";

  const answer = await askSchool(seeTest, { assignmentId });

  if (answer.status !== "ready" || !answer.data) {
    return answer.status === "ready" ? { data: null, status: "ready" } : answer;
  }

  const { data: test } = answer;
  const names = await getSkillNameRows(toIdKey(test.questions.map(({ skillId }) => skillId)));
  const skillNames = Object.fromEntries(names.map(({ id, name }) => [id, name]));

  return {
    data: {
      ...test,
      skillNames,
      skills: test.skills.map((skill) => ({ ...skill, name: skillNames[skill.skillId] ?? "" })),
    },
    status: "ready",
  };
}

export async function getTestPaper(
  assignmentId: string,
): Promise<SchoolAnswer<TestOnPaper | null>> {
  "use cache: private";

  return askSchool(seeTestPaper, { assignmentId });
}

export async function getTestToTake(
  assignmentId: string,
): Promise<SchoolAnswer<TestToTake | null>> {
  "use cache: private";

  return askSchool(seeTestToTake, { assignmentId });
}
