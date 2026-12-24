import { answerCourseQuestion } from "./answer-question";
import {
  approveEdition,
  approveTraining,
  changeTraining,
  markLessonRead,
  retireTraining,
} from "./change-training";
import { listPoints } from "./list-points";
import { listTrainings } from "./list-trainings";
import { seeTraining } from "./see-training";
import { addPoints, settlePoints } from "./settle-points";
import { startBlankCourse, startCourse } from "./start-course";
import { takeLibraryCourse } from "./take-library-course";

/** What whoever writes the company's courses can do with them. */
export const TRAINING_CAPABILITIES = [
  addPoints,
  answerCourseQuestion,
  approveEdition,
  approveTraining,
  changeTraining,
  listPoints,
  listTrainings,
  markLessonRead,
  retireTraining,
  seeTraining,
  settlePoints,
  startBlankCourse,
  startCourse,
  takeLibraryCourse,
] as const;
