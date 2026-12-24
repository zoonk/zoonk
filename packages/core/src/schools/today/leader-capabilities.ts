import { type SchoolCapability } from "../access/define-school-capability";
import { seeSchoolDay } from "./see-school-day";

/** What whoever leads a school reads about all of it. */
export const LEADER_CAPABILITIES = [seeSchoolDay] as const satisfies readonly SchoolCapability[];
