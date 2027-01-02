import { type SchoolCapability } from "../access/define-school-capability";
import { seeAbsenceNotice } from "../attention/absence-notice";
import {
  addToTalk,
  bringTalkBack,
  comeBackTo,
  endTalk,
  planTalk,
  sayItHelped,
  tickTalk,
} from "../attention/change-talks";
import { listMySteps, seeComeBacks } from "../attention/my-steps";
import { countToTalk, seeToTalk } from "../attention/see-to-talk";
import { seeHistory } from "../history/see-history";
import { remindReader } from "../messages/remind-reader";
import { changeNoteKinds, seeNoteSettings } from "../notes/note-settings";
import { exportResults } from "../results/export-results";
import { exportTownResults, listTownRows } from "../results/export-town";
import { listQuestionShares } from "../results/see-question-shares";
import { seeResults } from "../results/see-results";
import { seeResultSkills, seeStuckStudents } from "../results/see-skills";
import { seeTownResults } from "../results/see-town";
import { seeTownSquare } from "../results/see-town-square";
import { seeTownUse, seeTownUseSquare, seeUse, seeUseSquare } from "../results/see-use";
import { seeFamiliesWaiting } from "./see-families-waiting";
import { seeSchoolDay } from "./see-school-day";

/** What whoever leads a school sees and decides about all of it. */
export const LEADER_CAPABILITIES = [
  addToTalk,
  bringTalkBack,
  changeNoteKinds,
  comeBackTo,
  countToTalk,
  endTalk,
  exportResults,
  exportTownResults,
  listQuestionShares,
  listTownRows,
  listMySteps,
  planTalk,
  remindReader,
  sayItHelped,
  seeAbsenceNotice,
  seeComeBacks,
  seeFamiliesWaiting,
  seeHistory,
  seeNoteSettings,
  seeResults,
  seeResultSkills,
  seeSchoolDay,
  seeStuckStudents,
  seeTownResults,
  seeTownSquare,
  seeTownUse,
  seeTownUseSquare,
  seeToTalk,
  seeUse,
  seeUseSquare,
  tickTalk,
] as const satisfies readonly SchoolCapability[];
