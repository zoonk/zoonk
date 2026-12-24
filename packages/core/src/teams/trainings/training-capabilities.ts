import { hideNamesFromAi, letAiPropose, seeOwnAi } from "../ai/own-ai";
import { seeWorkplace } from "../ai/see-workplace";
import {
  addDocumentAddress,
  addDocumentFile,
  openDocumentUpload,
  readDocumentAgain,
  skipUnreadPages,
  takeOutDocument,
} from "../documents/change-documents";
import { listDocuments } from "../documents/list-documents";
import { seeDocumentFile, seeDocumentPage } from "../documents/see-document-page";
import { addLanguage, updateLanguage } from "../languages/add-language";
import { searchLibrary } from "../library/search-library";
import { seeLibraryChapter } from "../library/see-library-chapter";
import { askColleague } from "../notes/ask-colleague";
import { findColleagues } from "../people/find-colleagues";
import { makeSentSituation } from "../proposals/make-sent-situation";
import {
  declineProposal,
  listProposals,
  openProposalPart,
  seeProposal,
} from "../proposals/see-proposals";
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
import { setOpeningPractice } from "./opening-practice";
import { dropCourseChanges, publishCourseChanges } from "./publish-changes";
import { seeCourseChanges } from "./see-course-changes";
import { seeTraining } from "./see-training";
import { seeWritingCost } from "./see-writing-cost";
import { setCourseMark, writeCourseTest } from "./set-course-test";
import { settlePoints } from "./settle-points";
import { askToSign, setCoursePolicy } from "./signing";
import { startBlankCourse, startCourse } from "./start-course";
import { takeLibraryCourse } from "./take-library-course";
import { writeWhatFailed } from "./write-again";
import { addPoints, changeInWords } from "./write-points";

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
  askToSign,
  changeInWords,
  changeTraining,
  declineProposal,
  dropCourseChanges,
  findColleagues,
  hideNamesFromAi,
  letAiPropose,
  listDocuments,
  listPoints,
  listProposals,
  makeSentSituation,
  listTrainings,
  markLessonRead,
  openDocumentUpload,
  openProposalPart,
  publishCourseChanges,
  readDocumentAgain,
  retireTraining,
  seeCourseChanges,
  seeDocumentFile,
  seeDocumentPage,
  seeOwnAi,
  seeProposal,
  seeTraining,
  seeWorkplace,
  searchLibrary,
  seeLibraryChapter,
  seeWritingCost,
  setCourseMark,
  setCoursePolicy,
  setOpeningPractice,
  settlePoints,
  skipUnreadPages,
  startBlankCourse,
  startCourse,
  takeLibraryCourse,
  takeOutDocument,
  updateLanguage,
  writeCourseTest,
  writeWhatFailed,
] as const;
