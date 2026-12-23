import { type SchoolCapability } from "./access/define-school-capability";
import {
  answerImport,
  fillImport,
  saveImport,
  startImport,
  undoImport,
} from "./imports/import-capabilities";
import { seeImport, seeLastImport } from "./imports/see-import";
import { addStudent, changePerson } from "./people/change-person";
import { seeClassChoices } from "./people/class-choices";
import { leaveSchool, moveStudent, undoEnrollmentChange } from "./people/enrollments";
import {
  addContact,
  addGuardian,
  changeCustody,
  removeGuardian,
  seeContacts,
  seeCustody,
  stopContact,
} from "./people/family";
import { askToCorrectAlert, listAlerts, saveHealthNote } from "./people/health-notes";
import { joinPeople, splitPeople } from "./people/join-people";
import { listPeople } from "./people/list-people";
import { seePerson } from "./people/see-person";
import { seeFirstDay } from "./schools/first-day";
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
  addContact,
  addGuardian,
  addSchoolToNetwork,
  addStudent,
  answerImport,
  askToCorrectAlert,
  changeCustody,
  changePerson,
  changeSchoolCrest,
  changeSchoolLook,
  changeSchoolStart,
  fillImport,
  joinNetwork,
  joinPeople,
  leaveNetwork,
  leaveSchool,
  listAlerts,
  listPeople,
  moveStudent,
  openFirstYear,
  removeGuardian,
  removeSchoolFromNetwork,
  saveHealthNote,
  saveImport,
  seeAgreement,
  seeClassChoices,
  seeContacts,
  seeCustody,
  seeFirstDay,
  seeImport,
  seeLastImport,
  seePerson,
  seeSchoolLook,
  seeSchoolStart,
  splitPeople,
  startImport,
  stopContact,
  undoEnrollmentChange,
  undoImport,
];
