import { type SchoolCapability } from "./access/define-school-capability";
import { askToCorrectAlert, listAlerts, saveHealthNote } from "./people/health-notes";
import { seeContract } from "./plans/see-contract";
import {
  addSchoolToNetwork,
  joinNetwork,
  leaveNetwork,
  removeSchoolFromNetwork,
} from "./schools/join-network";
import { changeSchoolCrest, changeSchoolLook, seeSchoolLook } from "./schools/school-look";

/**
 * Everything a person can see or change in a school. The permission test runs over it, so one that isn't
 * here fails its own area's checks, and one without a case in `capability-cases.ts` fails there.
 */
export const SCHOOL_CAPABILITIES: readonly SchoolCapability[] = [
  addSchoolToNetwork,
  askToCorrectAlert,
  changeSchoolCrest,
  changeSchoolLook,
  joinNetwork,
  leaveNetwork,
  listAlerts,
  removeSchoolFromNetwork,
  saveHealthNote,
  seeContract,
  seeSchoolLook,
];
