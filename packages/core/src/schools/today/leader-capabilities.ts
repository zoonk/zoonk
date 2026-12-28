import { type SchoolCapability } from "../access/define-school-capability";
import { seeAbsenceNotice } from "../attention/absence-notice";
import {
  addToTalk,
  bringTalkBack,
  endTalk,
  planTalk,
  sayItHelped,
  tickTalk,
} from "../attention/change-talks";
import { listMySteps } from "../attention/my-steps";
import { countToTalk, seeToTalk } from "../attention/see-to-talk";
import { seeHistory } from "../history/see-history";
import { changeNoteKinds, seeNoteSettings } from "../notes/note-settings";
import { exportResults } from "../results/export-results";
import { exportTownResults, listTownRows } from "../results/export-town";
import { listQuestionShares } from "../results/see-question-shares";
import { seeResults } from "../results/see-results";
import { seeResultSkills, seeStuckStudents } from "../results/see-skills";
import { seeTownResults } from "../results/see-town";
import { seeTownSquare } from "../results/see-town-square";
import { seeFamiliesWaiting } from "./see-families-waiting";
import { seeSchoolDay } from "./see-school-day";

/** What whoever leads a school sees and decides about all of it. */
export const LEADER_CAPABILITIES = [
  addToTalk,
  bringTalkBack,
  changeNoteKinds,
  countToTalk,
  endTalk,
  exportResults,
  exportTownResults,
  listQuestionShares,
  listTownRows,
  listMySteps,
  planTalk,
  sayItHelped,
  seeAbsenceNotice,
  seeFamiliesWaiting,
  seeHistory,
  seeNoteSettings,
  seeResults,
  seeResultSkills,
  seeSchoolDay,
  seeStuckStudents,
  seeTownResults,
  seeTownSquare,
  seeToTalk,
  tickTalk,
] as const satisfies readonly SchoolCapability[];
