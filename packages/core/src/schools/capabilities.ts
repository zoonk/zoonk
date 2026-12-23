import { type SchoolCapability } from "./access/define-school-capability";
import { exportHistory, seeHistory } from "./history/see-history";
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
  openStudentCard,
  openStudentPictures,
  seeClassKeys,
} from "./keys/class-keys";
import { askToCorrectAlert, listAlerts, saveHealthNote } from "./people/health-notes";
import { dropRole, saveRole, seeRoles } from "./roles/school-roles";
import { endRole, giveRole } from "./roles/staff-roles";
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
  seeSchoolLook,

  // Getting in: keys, invitations, roles and the history of all of it.
  dropRole,
  endRole,
  exportHistory,
  giveRole,
  inviteFamilies,
  inviteStaff,
  listLockedOut,
  makeClassCards,
  openClassCode,
  openStudentCard,
  openStudentPictures,
  saveRole,
  seeClassKeys,
  seeFamiliesToInvite,
  seeHistory,
  seeRoles,
  seeStaffToInvite,
];
