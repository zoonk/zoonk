import { type SchoolCapability } from "./access/define-school-capability";
import { changeAiSettings, seeAiSettings } from "./ai/ai-settings";
import { seeAiHelp } from "./ai/see-ai-help";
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
import { askForPerson, countAsks, goToStudent, sayWeTalked, seeAsks, seeTalk } from "./safety/asks";
import { changeHelpers, seeHelperSettings } from "./safety/helper-settings";
import {
  addSchoolToNetwork,
  joinNetwork,
  leaveNetwork,
  removeSchoolFromNetwork,
} from "./schools/join-network";
import { changeSchoolCrest, changeSchoolLook, seeSchoolLook } from "./schools/school-look";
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
import { seeToGive } from "./work/see-to-give";

/**
 * Everything a person can see or change in a school. The permission test runs over it, so one that isn't
 * here fails its own area's checks, and one without a case in `capability-cases.ts` fails there.
 */
export const SCHOOL_CAPABILITIES: readonly SchoolCapability[] = [
  addSchoolToNetwork,
  answerGivenLesson,
  askToCorrectAlert,
  changeSchoolCrest,
  changeSchoolLook,
  finishLesson,
  joinNetwork,
  keepLessonClock,
  keepLessonPlace,
  leaveNetwork,
  listAlerts,
  openNextLesson,
  removeSchoolFromNetwork,
  saveHealthNote,
  seeAiHelp,
  seeGivenLesson,
  seeGivenWork,
  seeNextLesson,
  seeSchoolLook,
  startLesson,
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
  seePractice,
  seeTalk,
  seeToCheck,
  seeToGive,
  seeWorkFile,
  seeWorkFolder,
  startPractice,
  takeBackHandIn,
  takeBackWork,
];
