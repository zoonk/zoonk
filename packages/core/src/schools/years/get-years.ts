import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeNextYear } from "./next-year";
import { listSchoolYears, seeSchoolYear } from "./see-school-year";

export async function getSchoolYears({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(listSchoolYears, { schoolId });
}

export async function getSchoolYear({ language, yearId }: { language: string; yearId: string }) {
  "use cache: private";

  return askSchool(seeSchoolYear, { language, yearId });
}

export async function getNextYear({ yearId }: { yearId: string }) {
  "use cache: private";

  return askSchool(seeNextYear, { yearId });
}
