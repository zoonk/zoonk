import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeFamilyRequests } from "../families/family-people";
import { seeAbsences } from "./list-absences";
import { seeSaidAway } from "./said-away";
import { seeAlarms } from "./see-alarms";

/** The children nobody has heard about, as the office's page draws them. */
export async function getAbsences({ schoolId }: { schoolId: string }) {
  "use cache: private";
  return askSchool(seeAbsences, { schoolId });
}

export async function getAlarms({ schoolId }: { schoolId: string }) {
  "use cache: private";
  return askSchool(seeAlarms, { schoolId });
}

/** The days a student won't come, for whoever writes them down when their family calls. */
export async function getSaidAway({ personId }: { personId: string }) {
  "use cache: private";
  return askSchool(seeSaidAway, { personId });
}

/** What families asked the office to change. */
export async function getFamilyRequests({ schoolId }: { schoolId: string }) {
  "use cache: private";
  return askSchool(seeFamilyRequests, { schoolId });
}
