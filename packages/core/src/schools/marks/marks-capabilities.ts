import { type SchoolCapability } from "../access/define-school-capability";
import { seeDiary, seeDiaryToPrint, seeHasDiary } from "../diary/see-diary";
import { changeCalmTime, seeCalmTime } from "./calm-time";
import {
  changeClosedMark,
  closeTerm,
  saveBroughtResult,
  shareTerm,
  takeBackTerm,
} from "./close-term";
import { addMarkColumn, askForMissing, changeMarkColumn, removeMarkColumn } from "./columns";
import { decideYear, seeCouncil } from "./council";
import { closeClassYear, seePapers } from "./papers";
import { draftComments, saveComment, seeReports } from "./reports";
import { saveMarks } from "./save-marks";
import { seeGrades } from "./see-grades";
import { seeOwnTest } from "./see-own-test";
import { shareYear, takeBackYear } from "./share-year";
import { seeSharedMarks } from "./shared-marks";
import { addSkillColumns, seeSkillsToGrade } from "./skill-columns";

/** Marks, comments, the council, report cards and the class diary. */
export const MARKS_CAPABILITIES = [
  addMarkColumn,
  addSkillColumns,
  askForMissing,
  changeCalmTime,
  changeClosedMark,
  changeMarkColumn,
  closeClassYear,
  closeTerm,
  decideYear,
  draftComments,
  removeMarkColumn,
  saveBroughtResult,
  saveComment,
  saveMarks,
  seeCalmTime,
  seeCouncil,
  seeDiary,
  seeDiaryToPrint,
  seeHasDiary,
  seeGrades,
  seeOwnTest,
  seePapers,
  seeReports,
  seeSharedMarks,
  seeSkillsToGrade,
  shareTerm,
  shareYear,
  takeBackTerm,
  takeBackYear,
] as const satisfies readonly SchoolCapability[];
