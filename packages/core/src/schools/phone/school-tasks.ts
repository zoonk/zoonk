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
  askForStudentCode,
  findClass,
  leaveDevice,
  signInStudentByEmail,
  signInWithPictures,
  signInWithScan,
  signOutEverywhere,
} from "../keys/sign-in-tasks";
import { sendSpokenLine } from "../language/say-line";
import { hearMyAnswer, sendAnswerFile } from "../messages/message-tasks";
import { askForStops } from "../paths/ask-for-missing";
import { openPaths } from "../paths/get-paths-to-give";
import { sendPieceOfVoice } from "../reading/hear-piece";
import { openRoom, openTestRoom } from "../room/get-room";
import { writeToZoonk } from "../schools/ask-zoonk";
import { whoAmI } from "../schools/who-am-i";
import { openMyDay } from "../student/get-my-day";
import { openMySubject, openMySubjects } from "../student/get-my-subjects";
import { openTown, openTownSchool } from "../town/town-tasks";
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
  askForStops,
  askForStudentCode,
  askWhyWrong,
  checkLessonAnswer,
  findClass,
  hearMyAnswer,
  leaveDevice,
  openKeptDay,
  openMyDay,
  openMySubject,
  openMySubjects,
  openPaths,
  openReport,
  openRoom,
  openTestRoom,
  openTown,
  openTownSchool,
  proveNewContact,
  readPhotoText,
  seeFamilyDoor,
  sendAnswerFile,
  sendBoardPhoto,
  sendPieceOfVoice,
  sendSpokenLine,
  sendTestSheet,
  sendWorkFile,
  signInFamily,
  signInFamilyByAddress,
  signInStudentByEmail,
  signInWithPictures,
  signInWithScan,
  signOutEverywhere,
  whoAmI,
  writeToZoonk,
];
