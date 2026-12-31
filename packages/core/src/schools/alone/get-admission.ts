import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeAdmission } from "./see-admission";

export async function getAdmission({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeAdmission, { schoolId });
}
