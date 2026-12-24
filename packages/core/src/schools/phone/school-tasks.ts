import { proveSecondStep, sendSecondStepCode } from "../access/second-step-tasks";
import { askWhyWrong } from "../ai/help-with-answer";
import { answerAboutSchool, askAboutSchool } from "../ask/ask-school-question";
import { findSchoolTopics } from "../ask/find-topics";
import { openOwnSearch } from "../ask/open-own-search";
import { openSearch } from "../ask/open-search";
import { sayContentIsWrong } from "../content/report-content";
import { openKeptDay } from "../day/get-kept-day";
import { openReport } from "../families/get-family";
import { askForNewContact, proveNewContact } from "../families/own-contacts";
import {
  askForCodeByAddress,
  askForFamilyCode,
  seeFamilyDoor,
  signInFamily,
  signInFamilyByAddress,
} from "../families/sign-in-tasks";
import { acceptInvitation, openInvitation } from "../invitations/invitation-tasks";
import {
  findClass,
  leaveDevice,
  signInWithPictures,
  signInWithScan,
  signOutEverywhere,
} from "../keys/sign-in-tasks";
import { searchLibrary } from "../library/find-in-library";
import { openItemStanding } from "../library/get-item-standing";
import { listFileClasses, openLibrary, openLibraryItem } from "../library/get-library";
import { askForOwnLessons, sendTeacherFile } from "../library/teacher-file";
import { hearMyAnswer, sendAnswerFile } from "../messages/message-tasks";
import { sendPieceOfVoice } from "../reading/hear-piece";
import { openRoom, openTestRoom } from "../room/get-room";
import { writeToZoonk } from "../schools/ask-zoonk";
import { whoAmI } from "../schools/who-am-i";
import { openMyDay } from "../student/get-my-day";
import { openMySubject, openMySubjects } from "../student/get-my-subjects";
import { askToChangePlan } from "../teaching/ask-plan-change";
import { openPlan, openPlanDraft } from "../teaching/get-plan";
import { listPlans, listWhatsNext } from "../teaching/get-plan-list";
import { openWeek } from "../teaching/get-week";
import { findPlanForSkill } from "../teaching/plan-for-skill";
import { listPlanNews } from "../teaching/plan-news";
import { makeTest, openTestBank, swapQuestion } from "../tests/make-test";
import { askForTestQuestion } from "../tests/write-question";
import { openTraining, openTrainingLesson } from "../training/get-training";
import { listTextsToGive, openGiveMenu, openToGive } from "../work/get-to-give";
import { handInForThem, sendTestSheet, sendWorkFile } from "../work/store-work-file";
import { checkLessonAnswer } from "../work/student-lesson";
import { readPhotoText } from "../writing/read-photo";
import { type SchoolTask } from "./define-school-task";

/**
 * What a phone app asks for that isn't one capability. One capability with something added belongs in the
 * list of capabilities, with a `complete` of its own.
 */
export const SCHOOL_TASKS: readonly SchoolTask[] = [
  acceptInvitation,
  answerAboutSchool,
  askAboutSchool,
  askForCodeByAddress,
  askForFamilyCode,
  askForNewContact,
  askForOwnLessons,
  askForTestQuestion,
  askToChangePlan,
  askWhyWrong,
  checkLessonAnswer,
  findClass,
  findPlanForSkill,
  findSchoolTopics,
  handInForThem,
  hearMyAnswer,
  leaveDevice,
  listFileClasses,
  listPlanNews,
  listPlans,
  listTextsToGive,
  listWhatsNext,
  makeTest,
  openGiveMenu,
  openInvitation,
  openItemStanding,
  openKeptDay,
  openLibrary,
  openLibraryItem,
  openMyDay,
  openMySubject,
  openMySubjects,
  openOwnSearch,
  openPlan,
  openPlanDraft,
  openReport,
  openRoom,
  openSearch,
  openTestBank,
  openTestRoom,
  openToGive,
  openTraining,
  openTrainingLesson,
  openWeek,
  proveNewContact,
  proveSecondStep,
  readPhotoText,
  sayContentIsWrong,
  searchLibrary,
  seeFamilyDoor,
  sendAnswerFile,
  sendPieceOfVoice,
  sendSecondStepCode,
  sendTeacherFile,
  sendTestSheet,
  sendWorkFile,
  signInFamily,
  signInFamilyByAddress,
  signInWithPictures,
  signInWithScan,
  signOutEverywhere,
  swapQuestion,
  whoAmI,
  writeToZoonk,
];
