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
} from "./classes/change-class";
import { listClasses } from "./classes/list-classes";
import { makeClass } from "./classes/make-class";
import { addNamedSubject } from "./classes/own-subjects";
import { seeClassSetup } from "./classes/see-class-setup";
import { seeNewClass } from "./classes/see-new-class";
import { setClassHours } from "./classes/set-class-hours";
import { listTeachers, setClassTeacher, setSubjectTeacher, setTeaching } from "./classes/teachers";
import { seeTeachingChoices } from "./classes/teaching-choices";
import { LANGUAGE_AND_COURSE_CAPABILITIES } from "./courses/course-capabilities";
import { listCourseGrades } from "./courses/course-shelf";
import { DATA_CAPABILITIES } from "./data/data-capabilities";
import { addBoardPhoto, removeBoardPhoto, seeBoardPhoto, seeBoardPhotos } from "./day/board-photos";
import { listToday } from "./day/list-today";
import { seatNewcomer, seeNewcomer } from "./day/newcomer";
import { sayHowItWent } from "./day/say-how-it-went";
import { seeClass } from "./day/see-class";
import { seeClassLearning } from "./day/see-class-learning";
import { seeStudentFamily, seeStudentLearning } from "./day/see-student";
import { FAMILY_CAPABILITIES } from "./families/family-capabilities";
import { answerImport, fillImport, saveImport, startImport } from "./imports/import-capabilities";
import { seeImport, seeLastImport } from "./imports/see-import";
import { undoImport } from "./imports/undo-import";
import { seeWhoBrings } from "./imports/who-brings";
import { INVITATION_CAPABILITIES } from "./invitations/invitation-capabilities";
import {
  makeClassCards,
  openClassCode,
  openClassPictures,
  openStudentCard,
  openStudentPictures,
  seeClassKeys,
} from "./keys/class-keys";
import { emailClass } from "./keys/email-class";
import { listLockedOut } from "./keys/locked-out";
import { changeSignInSettings, seeSignInSettings } from "./keys/sign-in-settings";
import { dismissSpokenLine } from "./language/say-line";
import { dropLateChange, keepLateChange, seeLateChanges } from "./late/late-changes";
import { MARKS_CAPABILITIES } from "./marks/marks-capabilities";
import { removeNote, saveNote, seeNotes } from "./notes/person-notes";
import { PATH_CAPABILITIES } from "./paths/path-capabilities";
import { changeStudentGrade } from "./people/change-grade";
import { addStudent, changePerson } from "./people/change-person";
import { seeClassChoices } from "./people/class-choices";
import { addGuardian, changeCustody, removeGuardian, seeCustody } from "./people/custody";
import { leaveSchool, moveStudent, undoEnrollmentChange } from "./people/enrollments";
import { addContact, seeContacts, stopContact } from "./people/family";
import {
  askToCorrectAlert,
  removeHealthNote,
  saveHealthNote,
  seeHealth,
  settleAskedAlert,
} from "./people/health-notes";
import { saveHomeAddress } from "./people/home-address";
import { joinPeople, splitPeople } from "./people/join-people";
import { listPeople } from "./people/list-people";
import { seePerson } from "./people/see-person";
import { saveStudentEmails } from "./people/student-emails";
import { exportClassReport } from "./results/export-class-report";
import { seeClassReport, seeReportSkill } from "./results/see-class-report";
import { dropRole, saveRole, seeRoles } from "./roles/school-roles";
import { endRole, giveRole, leaveStaff } from "./roles/staff-roles";
import { ROOM_CAPABILITIES } from "./room/room-capabilities";
import { ROUND_CAPABILITIES } from "./rounds/round-capabilities";
import { askForPerson, goToStudent, sayWeTalked, seeTalk } from "./safety/asks";
import { changeHelpers, seeHelperSettings } from "./safety/helper-settings";
import { countAsks, seeAsks } from "./safety/see-asks";
import { seeFirstDay } from "./schools/first-day";
import { acceptAgreement, acceptTownAgreement, seeAgreement } from "./schools/school-agreement";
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
import { STUDENT_CAPABILITIES } from "./student/student-capabilities";
import { TEACHING_CAPABILITIES } from "./teaching/teaching-capabilities";
import { TEST_CAPABILITIES } from "./tests/test-capabilities";
import { LEADER_CAPABILITIES } from "./today/leader-capabilities";
import { TOWN_CAPABILITIES } from "./town/town-capabilities";
import { TRAINING_CAPABILITIES } from "./training/training-capabilities";
import { changeDueDay } from "./work/change-due-day";
import { checkAnswer, checkWork, seeToCheck } from "./work/check-work";
import { giveWork, takeBackWork } from "./work/give-work";
import { HAND_IN_CAPABILITIES } from "./work/hand-in-capabilities";
import { letGoAhead } from "./work/let-go-ahead";
import {
  answerGivenLesson,
  finishLesson,
  keepLessonClock,
  keepLessonPlace,
  openNextLesson,
  startLesson,
} from "./work/play-lesson";
import { answerPractice, finishPractice, seePractice, startPractice } from "./work/practice";
import { seeAssignment } from "./work/see-assignment";
import { seeClassWork } from "./work/see-class-work";
import { seeHandIn } from "./work/see-hand-in";
import { seeGivenLesson, seeGivenWork, seeLessonStart, seeNextLesson } from "./work/see-lesson";
import { seeOwnReply } from "./work/see-own-reply";
import { seePracticeQuestions } from "./work/see-practice-questions";
import { seeToGive } from "./work/see-to-give";
import { WRITING_CAPABILITIES } from "./writing-capabilities";
import { YEAR_CAPABILITIES } from "./years/year-capabilities";

/**
 * Everything a person can see or change in a school. The permission test runs over it, so one that isn't
 * here fails its own area's checks, and one without a case in `capability-cases.ts` fails there.
 */
export const SCHOOL_CAPABILITIES: readonly SchoolCapability[] = [
  acceptAgreement,
  acceptTownAgreement,
  addContact,
  addGuardian,
  addStudent,
  dismissSpokenLine,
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
  saveHomeAddress,
  saveStudentEmails,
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
  seeLessonStart,
  seeNextLesson,
  seePerson,
  seeSchoolLook,
  seeWhoBrings,

  // Its classes and how the school works.
  addClassSubject,
  addNamedSubject,
  addStudentsToClass,
  changeClass,
  removeClass,
  removeClassSubject,
  setClassCurriculum,
  setClassHours,
  listClasses,
  makeClass,
  seeClassSetup,
  seeNewClass,
  listTeachers,
  setClassTeacher,
  setSubjectTeacher,
  seeTeachingChoices,
  setTeaching,
  listCourseGrades,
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
  seeSchoolStart,
  splitPeople,
  startImport,
  settleAskedAlert,
  startLesson,
  stopContact,
  undoEnrollmentChange,
  undoImport,
  // The teacher's day.
  addBoardPhoto,
  dropLateChange,
  emailClass,
  keepLateChange,
  seeLateChanges,
  listToday,
  removeBoardPhoto,
  removeNote,
  saveNote,
  sayHowItWent,
  seatNewcomer,
  seeBoardPhoto,
  seeBoardPhotos,
  seeClass,
  seeClassLearning,
  seeNewcomer,
  seeNotes,
  seeRoll,
  seeStudentDays,
  seeStudentFamily,
  seeStudentLearning,
  takeAttendance,

  // Getting in: keys, invitations, roles and the history of all of it.
  changeSignInSettings,
  dropRole,
  endRole,
  giveRole,
  leaveStaff,
  listLockedOut,
  makeClassCards,
  openClassCode,
  openClassPictures,
  openStudentCard,
  openStudentPictures,
  saveRole,
  seeClassKeys,
  seeRoles,
  seeSignInSettings,

  // Given work, the student's own app and who they can ask for.
  answerPractice,
  askForPerson,
  changeAiSettings,
  changeHelpers,
  checkAnswer,
  checkWork,
  countAsks,
  finishPractice,
  changeDueDay,
  giveWork,
  goToStudent,
  letGoAhead,
  sayWeTalked,
  seeAiSettings,
  seeAsks,
  seeAssignment,
  exportClassReport,
  seeClassReport,
  seeReportSkill,
  seeClassWork,
  seeHandIn,
  seeHelperSettings,
  seeOwnReply,
  seePractice,
  seePracticeQuestions,
  seeTalk,
  seeToCheck,
  seeToGive,
  startPractice,
  takeBackWork,
  ...ASK_CAPABILITIES,
  ...LANGUAGE_AND_COURSE_CAPABILITIES,
  ...DATA_CAPABILITIES,
  ...HAND_IN_CAPABILITIES,
  ...INVITATION_CAPABILITIES,
  ...MONEY_CAPABILITIES,
  ...ROOM_CAPABILITIES,
  ...FAMILY_CAPABILITIES,
  ...MARKS_CAPABILITIES,
  ...PATH_CAPABILITIES,
  ...STUDENT_CAPABILITIES,
  ...TEACHING_CAPABILITIES,
  ...ROUND_CAPABILITIES,
  ...TEST_CAPABILITIES,
  ...TOWN_CAPABILITIES,
  ...TRAINING_CAPABILITIES,
  ...WRITING_CAPABILITIES,
  ...LEADER_CAPABILITIES,
  ...YEAR_CAPABILITIES,
];
