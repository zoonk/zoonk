import "server-only";
import { askSchool } from "../access/run-school-capability";
import { listLockedOut, seeClassKeys } from "./class-keys";

export async function getClassKeys({ classId }: { classId: string }) {
  "use cache: private";

  return askSchool(seeClassKeys, { classId });
}

/** Who can't sign in, in every class this person has. */
export async function getLockedOut() {
  "use cache: private";

  return askSchool(listLockedOut, {});
}
