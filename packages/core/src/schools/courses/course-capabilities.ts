import { seeLanguageWeeks, setWeeklyMinutes } from "../language/language-weeks";
import {
  checkLanguageStart,
  moveLanguageStudent,
  seeLanguageStudent,
  seeMyLanguage,
} from "../language/placement";
import {
  giveCourseToClass,
  giveCourseToGrade,
  giveLanguageToClass,
  takeCourseFromClass,
  takeCourseFromGrade,
} from "./give-course";

export const LANGUAGE_AND_COURSE_CAPABILITIES = [
  checkLanguageStart,
  moveLanguageStudent,
  seeLanguageStudent,
  seeMyLanguage,
  giveCourseToClass,
  giveCourseToGrade,
  giveLanguageToClass,
  seeLanguageWeeks,
  setWeeklyMinutes,
  takeCourseFromClass,
  takeCourseFromGrade,
] as const;
