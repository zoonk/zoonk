import { type SchoolCapability } from "./access/define-school-capability";
import { seeAiHelp } from "./ai/see-ai-help";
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
import { askToCorrectAlert, listAlerts, saveHealthNote } from "./people/health-notes";
import {
  addSchoolToNetwork,
  joinNetwork,
  leaveNetwork,
  removeSchoolFromNetwork,
} from "./schools/join-network";
import { changeSchoolCrest, changeSchoolLook, seeSchoolLook } from "./schools/school-look";
import { seeSchoolTools, switchSchoolTool } from "./settings/change-tools";
import {
  bringCurriculum,
  previewOwnCurriculum,
  removeOwnCurriculum,
  seeCurricula,
  setYearCurriculum,
} from "./settings/curricula";
import { changeGrading, previewGrading, seeGrading } from "./settings/grading";
import {
  answerGivenLesson,
  finishLesson,
  keepLessonClock,
  keepLessonPlace,
  openNextLesson,
  startLesson,
} from "./work/play-lesson";
import { seeGivenLesson, seeGivenWork, seeLessonWorks, seeNextLesson } from "./work/see-lesson";
import { addSchoolDays, removeSchoolDays, setHolidayDate } from "./years/change-days";
import { setDayLength, setSchoolCycle, setYearDates, splitYear } from "./years/change-year";
import { makeNextYear, seeNextYear } from "./years/next-year";
import {
  closeSchoolYear,
  dropDraftYear,
  openSchoolYear,
  startSchoolYear,
} from "./years/open-and-close";
import { listSchoolYears, seeSchoolYear } from "./years/see-school-year";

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
  seeLessonWorks,
  seeNextLesson,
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
  startSchoolYear,
  listSchoolYears,
  seeSchoolYear,
  startLesson,
];
