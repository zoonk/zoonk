import { type SchoolCapability } from "../access/define-school-capability";
import { exportHistory } from "../history/see-history";
import { exportAttendance, exportStudents } from "./export-class";
import { forgetChildRecords } from "./forget-child";
import { endHold, holdRecords } from "./hold-records";
import { seeSchoolData } from "./see-data";
import { takeChildRecords, takeSchoolRecords } from "./take-records";

/** How long records stay, and taking them out. */
export const DATA_CAPABILITIES = [
  endHold,
  exportHistory,
  exportAttendance,
  exportStudents,
  forgetChildRecords,
  holdRecords,
  seeSchoolData,
  takeChildRecords,
  takeSchoolRecords,
] as const satisfies readonly SchoolCapability[];
