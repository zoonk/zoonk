import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeFirstDay } from "./first-day";
import { seeAgreement } from "./school-agreement";
import { seeSchoolStart } from "./school-start";

export async function getSchoolStart({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeSchoolStart, { schoolId });
}

export async function getAgreement({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeAgreement, { schoolId });
}

export async function getFirstDay({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeFirstDay, { schoolId });
}
