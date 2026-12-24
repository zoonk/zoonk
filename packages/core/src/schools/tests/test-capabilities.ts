import { changeTest, draftTest, dropTest } from "./draft-test";
import { fixKey } from "./fix-key";
import { giveMoreTime, giveTest } from "./give-test";
import { seeOwnTest } from "./own-test";
import { rereadSheet, saveSheet } from "./save-sheet";
import { seeCardTest } from "./see-card-test";
import { listTestsByNumber, seeTestPaper } from "./see-paper";
import { seeStudentTest } from "./see-student-test";
import { seeTest } from "./see-test";
import { swapSheets } from "./swap-sheets";
import { answerTest, beatTest, handInTest, startTest } from "./take-test";
import { askForQuestion } from "./write-question";

/** Tests, from the first draft to what a class answered. */
export const TEST_CAPABILITIES = [
  answerTest,
  askForQuestion,
  beatTest,
  changeTest,
  draftTest,
  dropTest,
  fixKey,
  giveMoreTime,
  giveTest,
  handInTest,
  listTestsByNumber,
  rereadSheet,
  saveSheet,
  seeCardTest,
  seeOwnTest,
  seeStudentTest,
  seeTest,
  seeTestPaper,
  startTest,
  swapSheets,
];
