import { seeLanguageChoice } from "../language/language-choice";
import { seeLanguageWeeks, setWeeklyMinutes } from "../language/language-weeks";
import {
  checkLanguageStart,
  moveLanguageStudent,
  seeLanguageStudent,
  seeMyLanguage,
} from "../language/placement";
import { reviewLanguageWords } from "../language/review";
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
  reviewLanguageWords,
  giveCourseToClass,
  giveCourseToGrade,
  giveLanguageToClass,
  seeLanguageChoice,
  seeLanguageWeeks,
  setWeeklyMinutes,
  takeCourseFromClass,
  takeCourseFromGrade,
] as const;
