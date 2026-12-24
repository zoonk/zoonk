import {
  addDocumentAddress,
  addDocumentFile,
  openDocumentUpload,
  readDocumentAgain,
  skipUnreadPages,
  takeOutDocument,
} from "../documents/change-documents";
import { listDocuments } from "../documents/list-documents";
import { addLanguage, updateLanguage } from "../languages/add-language";
import { askColleague } from "../notes/ask-colleague";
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
import { dropCourseChanges, publishCourseChanges } from "./publish-changes";
import { seeCourseChanges } from "./see-course-changes";
import { seeTraining } from "./see-training";
import { addPoints, settlePoints } from "./settle-points";
import { startBlankCourse, startCourse } from "./start-course";
import { takeLibraryCourse } from "./take-library-course";
import { writeWhatFailed } from "./write-again";

/** What whoever writes the company's courses can do with them. */
export const TRAINING_CAPABILITIES = [
  addDocumentAddress,
  addDocumentFile,
  addLanguage,
  addPoints,
  answerCourseQuestion,
  approveEdition,
  approveTraining,
  askColleague,
  changeTraining,
  dropCourseChanges,
  listDocuments,
  listPoints,
  listTrainings,
  markLessonRead,
  openDocumentUpload,
  publishCourseChanges,
  readDocumentAgain,
  retireTraining,
  seeCourseChanges,
  seeTraining,
  settlePoints,
  skipUnreadPages,
  startBlankCourse,
  startCourse,
  takeLibraryCourse,
  takeOutDocument,
  updateLanguage,
  writeWhatFailed,
] as const;
