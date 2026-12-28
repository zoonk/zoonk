import { listClassTests } from "./class-tests";
import { countLateTest } from "./count-late";
import { changeTest, draftTest, dropTest } from "./draft-test";
import { endTest } from "./end-test";
import { draftFirstTest } from "./first-test-for";
import { fixKey } from "./fix-key";
import { changeTestDay, giveMoreTime, giveTest } from "./give-test";
import { keepTestOpen } from "./keep-open";
import { seeTestToTake } from "./own-test";
import { listOwnTests, seeTestToCopy } from "./own-tests";
import { rereadSheet, saveSheet } from "./save-sheet";
import { seeCardTest } from "./see-card-test";
import { seeTestPaper } from "./see-paper";
import { listTestsByNumber, seePile } from "./see-pile";
import { seeStudentTest } from "./see-student-test";
import { seeTest } from "./see-test";
import { shareTest, takeBackTest } from "./share-test";
import { swapSheets } from "./swap-sheets";
import { answerTest, beatTest, handInTest, startTest } from "./take-test";
import { tellOffice } from "./tell-office";
import { askForQuestion } from "./write-question";

/** Tests, from the first draft to what a class answered. */
export const TEST_CAPABILITIES = [
  answerTest,
  askForQuestion,
  beatTest,
  changeTest,
  changeTestDay,
  countLateTest,
  draftFirstTest,
  draftTest,
  dropTest,
  endTest,
  fixKey,
  giveMoreTime,
  giveTest,
  handInTest,
  keepTestOpen,
  listClassTests,
  listOwnTests,
  listTestsByNumber,
  rereadSheet,
  saveSheet,
  seeCardTest,
  seePile,
  seeTestToTake,
  seeStudentTest,
  seeTest,
  seeTestPaper,
  seeTestToCopy,
  shareTest,
  startTest,
  swapSheets,
  takeBackTest,
  tellOffice,
];
