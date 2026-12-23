import { type SchoolCapability } from "./access/define-school-capability";
import { seeRoll } from "./attendance/see-roll";
import { seeStudentDays } from "./attendance/see-student-days";
import { takeAttendance } from "./attendance/take-attendance";
import { listToday } from "./day/list-today";
import { seatNewcomer, seeNewcomer } from "./day/newcomer";
import { sayHowItWent } from "./day/say-how-it-went";
import { seeClass } from "./day/see-class";
import { seeClassLearning } from "./day/see-class-learning";
import { seeStudent, seeStudentFamily, seeStudentLearning } from "./day/see-student";
import { removeNote, saveNote, seeNotes } from "./notes/person-notes";
import { askToCorrectAlert, listAlerts, saveHealthNote } from "./people/health-notes";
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
  // The teacher's day.
  listToday,
  removeNote,
  saveNote,
  sayHowItWent,
  seatNewcomer,
  seeClass,
  seeClassLearning,
  seeNewcomer,
  seeNotes,
  seeRoll,
  seeStudent,
  seeStudentDays,
  seeStudentFamily,
  seeStudentLearning,
  takeAttendance,
];
