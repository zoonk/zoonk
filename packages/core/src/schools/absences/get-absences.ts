import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeFamilyRequests } from "../families/family-people";
import { seeAbsences, seeAlarms } from "./list-absences";

/** The children nobody has heard about, as the office's page draws them. */
export async function getAbsences({ schoolId }: { schoolId: string }) {
  "use cache: private";
  return askSchool(seeAbsences, { schoolId });
}

export async function getAlarms({ schoolId }: { schoolId: string }) {
  "use cache: private";
  return askSchool(seeAlarms, { schoolId });
}

/** What families asked the office to change. */
export async function getFamilyRequests({ schoolId }: { schoolId: string }) {
  "use cache: private";
  return askSchool(seeFamilyRequests, { schoolId });
}
