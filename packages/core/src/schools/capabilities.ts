import { type SchoolCapability } from "./access/define-school-capability";
import { changeAiSettings, seeAiSettings } from "./ai/ai-settings";
import { seeAiHelp } from "./ai/see-ai-help";
import { ASK_CAPABILITIES } from "./ask/ask-capabilities";
import { seeRoll } from "./attendance/see-roll";
import { seeStudentDays } from "./attendance/see-student-days";
import { takeAttendance } from "./attendance/take-attendance";
import { MONEY_CAPABILITIES } from "./billing/money-capabilities";
import {
  addClassSubject,
  addStudentsToClass,
  changeClass,
  removeClass,
  removeClassSubject,
  setClassCurriculum,
  setSubjectHours,
} from "./classes/change-class";
import { listClasses } from "./classes/list-classes";
import { makeClass } from "./classes/make-class";
import { seeClassSetup } from "./classes/see-class-setup";
import { seeNewClass } from "./classes/see-new-class";
import { listTeachers, setClassTeacher, setSubjectTeacher } from "./classes/teachers";
import { listCourseGrades } from "./courses/course-shelf";
import {
  giveCourseToClass,
  giveCourseToGrade,
  takeCourseFromClass,
  takeCourseFromGrade,
} from "./courses/give-course";
import { DATA_CAPABILITIES } from "./data/data-capabilities";
import { listToday } from "./day/list-today";
import { seatNewcomer, seeNewcomer } from "./day/newcomer";
import { sayHowItWent } from "./day/say-how-it-went";
import { seeClass } from "./day/see-class";
import { seeClassLearning } from "./day/see-class-learning";
import { seeStudent, seeStudentFamily, seeStudentLearning } from "./day/see-student";
import { FAMILY_CAPABILITIES } from "./families/family-capabilities";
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
import { closeJoinAsk, listJoinAsks, takeInWhoAsked } from "./invitations/join-asks";
import {
  makeClassCards,
  openClassCode,
  openClassPictures,
  openStudentCard,
  openStudentPictures,
  seeClassKeys,
} from "./keys/class-keys";
import { listLockedOut } from "./keys/locked-out";
import { changeSignInSettings, seeSignInSettings } from "./keys/sign-in-settings";
import { dropLateChange, keepLateChange, seeLateChanges } from "./late/late-changes";
import { MARKS_CAPABILITIES } from "./marks/marks-capabilities";
import { removeNote, saveNote, seeNotes } from "./notes/person-notes";
import { changeStudentGrade } from "./people/change-grade";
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
import {
  askToCorrectAlert,
  removeHealthNote,
  saveHealthNote,
  seeHealth,
  settleAskedAlert,
} from "./people/health-notes";
import { joinPeople, splitPeople } from "./people/join-people";
import { listPeople } from "./people/list-people";
import { seePerson } from "./people/see-person";
import { dropRole, saveRole, seeRoles } from "./roles/school-roles";
import { endRole, giveRole } from "./roles/staff-roles";
import { ROOM_CAPABILITIES } from "./room/room-capabilities";
import { askForPerson, goToStudent, sayWeTalked, seeTalk } from "./safety/asks";
import { changeHelpers, seeHelperSettings } from "./safety/helper-settings";
import { countAsks, seeAsks } from "./safety/see-asks";
import { seeFirstDay } from "./schools/first-day";
import { acceptAgreement, seeAgreement } from "./schools/school-agreement";
import { changeSchoolCrest, changeSchoolLook, seeSchoolLook } from "./schools/school-look";
import { changeSchoolStart, openFirstYear, seeSchoolStart } from "./schools/school-start";
import { seeSchoolTools, switchSchoolTool } from "./settings/change-tools";
import {
  bringCurriculum,
  previewOwnCurriculum,
  removeOwnCurriculum,
  seeCurricula,
  setYearCurriculum,
} from "./settings/curricula";
import { changeGrading, previewGrading, seeGrading } from "./settings/grading";
import { listMyWork } from "./student/list-my-work";
import { TEACHING_CAPABILITIES } from "./teaching/teaching-capabilities";
import { TEST_CAPABILITIES } from "./tests/test-capabilities";
import { LEADER_CAPABILITIES } from "./today/leader-capabilities";
import { checkAnswer, checkWork, letGoAhead, seeToCheck } from "./work/check-work";
import { giveWork, takeBackWork } from "./work/give-work";
import { HAND_IN_CAPABILITIES } from "./work/hand-in-capabilities";
import {
  answerGivenLesson,
  finishLesson,
  keepLessonClock,
  keepLessonPlace,
  openNextLesson,
  startLesson,
} from "./work/play-lesson";
import { answerPractice, finishPractice, seePractice, startPractice } from "./work/practice";
import { seeAssignment, seeClassWork } from "./work/see-class-work";
import { seeHandIn } from "./work/see-hand-in";
import { seeGivenLesson, seeGivenWork, seeNextLesson } from "./work/see-lesson";
import { seeOwnReply } from "./work/see-own-reply";
import { seeToGive } from "./work/see-to-give";
import { WRITING_CAPABILITIES } from "./writing-capabilities";
import { addSchoolDays, removeSchoolDays, setHolidayDate } from "./years/change-days";
import { setDayLength, setSchoolCycle, setYearDates, splitYear } from "./years/change-year";
import { makeNextYear, seeNextYear } from "./years/next-year";
import { closeSchoolYear, dropDraftYear, openSchoolYear } from "./years/open-and-close";
import { listSchoolYears, seeSchoolYear } from "./years/see-school-year";

/**
 * Everything a person can see or change in a school. The permission test runs over it, so one that isn't
 * here fails its own area's checks, and one without a case in `capability-cases.ts` fails there.
 */
export const SCHOOL_CAPABILITIES: readonly SchoolCapability[] = [
  acceptAgreement,
  addContact,
  addGuardian,
  addStudent,
  answerGivenLesson,
  answerImport,
  askToCorrectAlert,
  changeCustody,
  changePerson,
  changeSchoolCrest,
  changeSchoolLook,
  changeSchoolStart,
  changeStudentGrade,
  fillImport,
  finishLesson,
  joinPeople,
  keepLessonClock,
  keepLessonPlace,
  leaveSchool,
  listPeople,
  moveStudent,
  openFirstYear,
  openNextLesson,
  removeGuardian,
  removeHealthNote,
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
  seeHealth,
  seeImport,
  seeLastImport,
  seeNextLesson,
  seePerson,
  seeSchoolLook,

  // The year, its classes and how the school works.
  addClassSubject,
  addStudentsToClass,
  changeClass,
  removeClass,
  removeClassSubject,
  setClassCurriculum,
  setSubjectHours,
  listClasses,
  makeClass,
  seeClassSetup,
  seeNewClass,
  listTeachers,
  setClassTeacher,
  setSubjectTeacher,
  listCourseGrades,
  giveCourseToClass,
  giveCourseToGrade,
  takeCourseFromClass,
  takeCourseFromGrade,
  seeSchoolTools,
  switchSchoolTool,
  bringCurriculum,
  previewOwnCurriculum,
  removeOwnCurriculum,
  seeCurricula,
  setYearCurriculum,
  changeGrading,
  previewGrading,
  seeGrading,
  addSchoolDays,
  removeSchoolDays,
  setHolidayDate,
  setDayLength,
  setSchoolCycle,
  setYearDates,
  splitYear,
  makeNextYear,
  seeNextYear,
  closeSchoolYear,
  dropDraftYear,
  openSchoolYear,
  listSchoolYears,
  seeSchoolYear,
  seeSchoolStart,
  splitPeople,
  startImport,
  settleAskedAlert,
  startLesson,
  stopContact,
  undoEnrollmentChange,
  undoImport,
  // The teacher's day.
  dropLateChange,
  keepLateChange,
  seeLateChanges,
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

  // Getting in: keys, invitations, roles and the history of all of it.
  changeSignInSettings,
  closeJoinAsk,
  dropRole,
  endRole,
  giveRole,
  inviteFamilies,
  inviteStaff,
  listJoinAsks,
  listLockedOut,
  makeClassCards,
  openClassCode,
  openClassPictures,
  openStudentCard,
  openStudentPictures,
  saveRole,
  seeClassKeys,
  seeFamiliesToInvite,
  seeRoles,
  seeSignInSettings,
  seeStaffToInvite,
  takeInWhoAsked,

  // Given work, the student's own app and who they can ask for.
  answerPractice,
  askForPerson,
  changeAiSettings,
  changeHelpers,
  checkAnswer,
  checkWork,
  countAsks,
  finishPractice,
  giveWork,
  goToStudent,
  letGoAhead,
  listMyWork,
  sayWeTalked,
  seeAiSettings,
  seeAsks,
  seeAssignment,
  seeClassWork,
  seeHandIn,
  seeHelperSettings,
  seeOwnReply,
  seePractice,
  seeTalk,
  seeToCheck,
  seeToGive,
  startPractice,
  takeBackWork,
  ...ASK_CAPABILITIES,
  ...DATA_CAPABILITIES,
  ...HAND_IN_CAPABILITIES,
  ...MONEY_CAPABILITIES,
  ...ROOM_CAPABILITIES,
  ...FAMILY_CAPABILITIES,
  ...MARKS_CAPABILITIES,
  ...TEACHING_CAPABILITIES,
  ...TEST_CAPABILITIES,
  ...WRITING_CAPABILITIES,
  ...LEADER_CAPABILITIES,
];
