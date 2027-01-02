import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeSchoolLook } from "./school-look";

export async function getSchoolLook({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeSchoolLook, { schoolId });
}
