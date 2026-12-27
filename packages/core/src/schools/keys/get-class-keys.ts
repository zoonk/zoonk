import "server-only";
import { cacheTag } from "next/cache";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { seeClassKeys } from "./class-keys";
import { listLockedOut } from "./locked-out";

/** It also shows who's in the class, by name, who has an email of their own, and whether the school lets students in. */
export async function getClassKeys({ classId }: { classId: string }) {
  "use cache: private";

  const answer = await askSchool(seeClassKeys, { classId });

  if (answer.status === "ready") {
    const { id: schoolId } = answer.data.school;

    cacheTag(
      getSchoolTag({ area: "classes", schoolId }),
      getSchoolTag({ area: "contacts", schoolId }),
      getSchoolTag({ area: "people", schoolId }),
      getSchoolTag({ area: "settings", schoolId }),
    );
  }

  return answer;
}

/** Who can't sign in, in every class this person has. */
export async function getLockedOut() {
  "use cache: private";

  return askSchool(listLockedOut, {});
}
