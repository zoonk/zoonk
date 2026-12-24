import "server-only";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { type TestToTake, seeTestToTake } from "./own-test";
import { type TestPile, seePile } from "./see-pile";
import { type SeenTest, seeTest } from "./see-test";

export type TestPage = SeenTest;

/** Null for one that isn't there. */
export async function getTest(assignmentId: string): Promise<SchoolAnswer<TestPage | null>> {
  "use cache: private";

  return askSchool(seeTest, { assignmentId });
}

export async function getTestPile(assignmentId: string): Promise<SchoolAnswer<TestPile | null>> {
  "use cache: private";

  return askSchool(seePile, { assignmentId });
}

export async function getTestToTake(
  assignmentId: string,
): Promise<SchoolAnswer<TestToTake | null>> {
  "use cache: private";

  return askSchool(seeTestToTake, { assignmentId });
}
