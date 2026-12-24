import { type SchoolCapability } from "../access/define-school-capability";
import { seeSchoolData } from "./see-data";
import { takeChildRecords, takeSchoolRecords } from "./take-records";

/** How long records stay, and taking them out. */
export const DATA_CAPABILITIES = [
  seeSchoolData,
  takeChildRecords,
  takeSchoolRecords,
] as const satisfies readonly SchoolCapability[];
