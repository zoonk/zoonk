import { type SchoolCapability } from "./access/define-school-capability";
import {
  answerImport,
  fillImport,
  saveImport,
  startImport,
  undoImport,
} from "./imports/import-capabilities";
import { seeImport } from "./imports/see-import";
import { askToCorrectAlert, listAlerts, saveHealthNote } from "./people/health-notes";
import {
  addSchoolToNetwork,
  joinNetwork,
  leaveNetwork,
  removeSchoolFromNetwork,
} from "./schools/join-network";
import { acceptAgreement, seeAgreement } from "./schools/school-agreement";
import { changeSchoolCrest, changeSchoolLook, seeSchoolLook } from "./schools/school-look";
import { changeSchoolStart, openFirstYear, seeSchoolStart } from "./schools/school-start";

/**
 * Everything a person can see or change in a school. The permission test runs over it, so one that isn't
 * here fails its own area's checks, and one without a case in `capability-cases.ts` fails there.
 */
export const SCHOOL_CAPABILITIES: readonly SchoolCapability[] = [
  acceptAgreement,
  addSchoolToNetwork,
  answerImport,
  askToCorrectAlert,
  changeSchoolCrest,
  changeSchoolLook,
  changeSchoolStart,
  fillImport,
  joinNetwork,
  leaveNetwork,
  listAlerts,
  openFirstYear,
  removeSchoolFromNetwork,
  saveHealthNote,
  saveImport,
  seeAgreement,
  seeImport,
  seeSchoolLook,
  seeSchoolStart,
  startImport,
  undoImport,
];
