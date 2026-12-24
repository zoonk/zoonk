import { type SchoolCapability } from "./access/define-school-capability";
import { seeAiHelp } from "./ai/see-ai-help";
import { exportHistory, seeHistory } from "./history/see-history";
import {
  answerImport,
  fillImport,
  saveImport,
  startImport,
  undoImport,
} from "./imports/import-capabilities";
import { seeImport, seeLastImport } from "./imports/see-import";
import {
  inviteFamilies,
  inviteStaff,
  seeFamiliesToInvite,
  seeStaffToInvite,
} from "./invitations/invite";
import {
  listLockedOut,
  makeClassCards,
  openClassCode,
  openClassPictures,
  openStudentCard,
  openStudentPictures,
  seeClassKeys,
} from "./keys/class-keys";
import { changeSignInSettings, seeSignInSettings } from "./keys/sign-in-settings";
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
import { dropRole, saveRole, seeRoles } from "./roles/school-roles";
import { endRole, giveRole } from "./roles/staff-roles";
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
import {
  answerGivenLesson,
  finishLesson,
  keepLessonClock,
  keepLessonPlace,
  openNextLesson,
  startLesson,
} from "./work/play-lesson";
import { seeGivenLesson, seeGivenWork, seeLessonWorks, seeNextLesson } from "./work/see-lesson";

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
  answerGivenLesson,
  answerImport,
  askToCorrectAlert,
  changeCustody,
  changePerson,
  changeSchoolCrest,
  changeSchoolLook,
  changeSchoolStart,
  fillImport,
  finishLesson,
  joinNetwork,
  joinPeople,
  keepLessonClock,
  keepLessonPlace,
  leaveNetwork,
  leaveSchool,
  listAlerts,
  listPeople,
  moveStudent,
  openFirstYear,
  openNextLesson,
  removeGuardian,
  removeSchoolFromNetwork,
  saveHealthNote,
  saveImport,
  seeAgreement,
  seeAiHelp,
  seeClassChoices,
  seeContacts,
  seeCustody,
  seeFirstDay,
  seeGivenLesson,
  seeGivenWork,
  seeImport,
  seeLastImport,
  seeLessonWorks,
  seeNextLesson,
  seePerson,
  seeSchoolLook,
  seeSchoolStart,
  splitPeople,
  startImport,
  startLesson,
  stopContact,
  undoEnrollmentChange,
  undoImport,

  // Getting in: keys, invitations, roles and the history of all of it.
  changeSignInSettings,
  dropRole,
  endRole,
  exportHistory,
  giveRole,
  inviteFamilies,
  inviteStaff,
  listLockedOut,
  makeClassCards,
  openClassCode,
  openClassPictures,
  openStudentCard,
  openStudentPictures,
  saveRole,
  seeClassKeys,
  seeFamiliesToInvite,
  seeHistory,
  seeRoles,
  seeSignInSettings,
  seeStaffToInvite,
];
