import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeSchoolData } from "./see-data";

export async function getSchoolData({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeSchoolData, { schoolId });
}
