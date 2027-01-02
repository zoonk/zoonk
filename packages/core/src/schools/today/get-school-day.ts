import "server-only";
import { cacheTag } from "next/cache";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { seeFamiliesWaiting } from "./see-families-waiting";
import { seeSchoolDay } from "./see-school-day";

/** It also shows which classes there are and who teaches them. */
export async function getSchoolDay({ schoolId }: { schoolId: string }) {
  "use cache: private";

  cacheTag(getSchoolTag({ area: "classes", schoolId }));
  return askSchool(seeSchoolDay, { schoolId });
}

export async function getFamiliesWaiting({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeFamiliesWaiting, { schoolId });
}
