import "server-only";
import { cacheTag } from "next/cache";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { listMySteps, seeComeBacks } from "./my-steps";

/** It also shows whom each step is about. */
export async function getMySteps({ schoolId }: { schoolId: string }) {
  "use cache: private";

  cacheTag(getSchoolTag({ area: "people", schoolId }));
  return askSchool(listMySteps, { schoolId });
}

export async function getComeBacks({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeComeBacks, { personId });
}
