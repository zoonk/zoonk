import { proveSecondStep, sendSecondStepCode } from "../access/second-step-tasks";
import { askWhyWrong } from "../ai/help-with-answer";
import { openKeptDay } from "../day/get-kept-day";
import { sendBoardPhoto } from "../day/store-board-photo";
import { openReport } from "../families/get-family";
import { askForNewContact, proveNewContact } from "../families/own-contacts";
import {
  askForCodeByAddress,
  askForFamilyCode,
  seeFamilyDoor,
  signInFamily,
  signInFamilyByAddress,
} from "../families/sign-in-tasks";
import {
  findClass,
  leaveDevice,
  signInWithPictures,
  signInWithScan,
  signOutEverywhere,
} from "../keys/sign-in-tasks";
import { hearMyAnswer, sendAnswerFile } from "../messages/message-tasks";
import { sendPieceOfVoice } from "../reading/hear-piece";
import { openRoom, openTestRoom } from "../room/get-room";
import { writeToZoonk } from "../schools/ask-zoonk";
import { whoAmI } from "../schools/who-am-i";
import { openMyDay } from "../student/get-my-day";
import { openMySubject, openMySubjects } from "../student/get-my-subjects";
import { sendTestSheet, sendWorkFile } from "../work/store-work-file";
import { checkLessonAnswer } from "../work/student-lesson";
import { readPhotoText } from "../writing/read-photo";
import { type SchoolTask } from "./define-school-task";

/**
 * What a phone app asks for that isn't one capability. One capability with something added belongs in the
 * list of capabilities, with a `complete` of its own.
 */
export const SCHOOL_TASKS: readonly SchoolTask[] = [
  askForCodeByAddress,
  askForFamilyCode,
  askForNewContact,
  askWhyWrong,
  checkLessonAnswer,
  findClass,
  hearMyAnswer,
  leaveDevice,
  openKeptDay,
  openMyDay,
  openMySubject,
  openMySubjects,
  openReport,
  openRoom,
  openTestRoom,
  proveNewContact,
  proveSecondStep,
  readPhotoText,
  seeFamilyDoor,
  sendAnswerFile,
  sendBoardPhoto,
  sendPieceOfVoice,
  sendSecondStepCode,
  sendTestSheet,
  sendWorkFile,
  signInFamily,
  signInFamilyByAddress,
  signInWithPictures,
  signInWithScan,
  signOutEverywhere,
  whoAmI,
  writeToZoonk,
];
