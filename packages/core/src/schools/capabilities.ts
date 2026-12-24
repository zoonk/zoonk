import {
  announceAbsence,
  callFamily,
  sayWhereTheyAre,
  seeAbsences,
  seeAlarms,
} from "./absences/list-absences";
import { type SchoolCapability } from "./access/define-school-capability";
import { changeAiSettings, seeAiSettings } from "./ai/ai-settings";
import { seeAiHelp } from "./ai/see-ai-help";
import { seeRoll } from "./attendance/see-roll";
import { seeStudentDays } from "./attendance/see-student-days";
import { takeAttendance } from "./attendance/take-attendance";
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
import { listToday } from "./day/list-today";
import { seatNewcomer, seeNewcomer } from "./day/newcomer";
import { sayHowItWent } from "./day/say-how-it-went";
import { seeClass } from "./day/see-class";
import { seeClassLearning } from "./day/see-class-learning";
import { seeStudent, seeStudentFamily, seeStudentLearning } from "./day/see-student";
import {
  answerFamilyRequest,
  askForAdult,
  chooseLanguage,
  seeFamily,
  seeFamilyRequests,
} from "./families/family-people";
import { listChildren, listQuestions } from "./families/list-children";
import { addOwnContact, removeOwnContact } from "./families/own-contacts";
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
  makeClassCards,
  openClassCode,
  openClassPictures,
  openStudentCard,
  openStudentPictures,
  seeClassKeys,
} from "./keys/class-keys";
import { listLockedOut } from "./keys/locked-out";
import { changeSignInSettings, seeSignInSettings } from "./keys/sign-in-settings";
import {
  bookMeeting,
  bookTogether,
  listMeetingsTogether,
  seeMeetingTimes,
} from "./meetings/book-meeting";
import { cancelMeeting, offerMeetings, seeMyMeetings } from "./meetings/offer-times";
import { seeAnswerFile } from "./messages/answer-files";
import { answerMessage } from "./messages/answer-message";
import { seeRecipients } from "./messages/find-recipients";
import { listTalks } from "./messages/list-talks";
import { openMessage, stopMessages } from "./messages/open-message";
import { seeMessage } from "./messages/see-message";
import { seeSentMessage, seeThread } from "./messages/see-thread";
import { sendMessage, sendToSchool, takeBackMessage, writeInTalk } from "./messages/send-message";
import { seeTeachers, writeToTeacher } from "./messages/write-to-teacher";
import { removeNote, saveNote, seeNotes } from "./notes/person-notes";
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
import { seeContract } from "./plans/see-contract";
import { dropRole, saveRole, seeRoles } from "./roles/school-roles";
import { endRole, giveRole } from "./roles/staff-roles";
import { openBoard, showOnBoard } from "./room/board";
import { seeBoardLesson } from "./room/board-lesson";
import { saveRoom } from "./room/save-room";
import { seeRoom } from "./room/see-room";
import { askForPerson, countAsks, goToStudent, sayWeTalked, seeAsks, seeTalk } from "./safety/asks";
import { changeHelpers, seeHelperSettings } from "./safety/helper-settings";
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
import { listMe } from "./student/me";
import { checkAnswer, checkWork, letGoAhead, seeToCheck } from "./work/check-work";
import { giveWork, takeBackWork } from "./work/give-work";
import { addWorkFile, handIn, keepDraft, removeWorkFile, takeBackHandIn } from "./work/hand-in";
import { handInFor, seeWorkFile, seeWorkFolder } from "./work/hand-in-for";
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
  seeContract,
  seeClassChoices,
  seeContacts,
  seeCustody,
  seeFirstDay,
  seeGivenLesson,
  seeGivenWork,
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
  startLesson,
  stopContact,
  undoEnrollmentChange,
  undoImport,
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

  // Given work, the student's own app and who they can ask for.
  addWorkFile,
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
  handIn,
  handInFor,
  keepDraft,
  letGoAhead,
  listMe,
  listMyWork,
  removeWorkFile,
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
  seeWorkFile,
  seeWorkFolder,
  startPractice,
  takeBackHandIn,
  takeBackWork,
  // Asking the whole room at once.
  openBoard,
  saveRoom,
  seeBoardLesson,
  seeRoom,
  showOnBoard,

  // Families: messages, absences, their own page and meetings.
  announceAbsence,
  callFamily,
  sayWhereTheyAre,
  seeAbsences,
  seeAlarms,
  answerFamilyRequest,
  askForAdult,
  chooseLanguage,
  seeFamily,
  seeFamilyRequests,
  listChildren,
  listQuestions,
  addOwnContact,
  removeOwnContact,
  bookMeeting,
  bookTogether,
  listMeetingsTogether,
  seeMeetingTimes,
  cancelMeeting,
  offerMeetings,
  seeMyMeetings,
  answerMessage,
  seeAnswerFile,
  seeRecipients,
  listTalks,
  openMessage,
  stopMessages,
  seeMessage,
  seeSentMessage,
  seeThread,
  sendMessage,
  sendToSchool,
  takeBackMessage,
  writeInTalk,
  seeTeachers,
  writeToTeacher,
];
