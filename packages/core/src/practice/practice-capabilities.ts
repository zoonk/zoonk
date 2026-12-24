import { type OwnCapability, type TeamsCapability } from "../teams/access/define-teams-capability";
import { claimPracticeAnswer, releasePracticeAnswer, savePracticeAnswer } from "./answer-line";
import { seeWhatToShow } from "./asked-to-show";
import { claimCallDoor, keepDoorWords, saveSaidOnCall } from "./call/hear-call-line";
import { readCallPerson } from "./call/open-call";
import { claimPracticeLine, releasePracticeLine } from "./claim-line";
import { claimSituation, keepSituation } from "./company-situation";
import { deletePractice } from "./delete-practice";
import { dropPracticeLine } from "./drop-line";
import { endPractice } from "./end-practice";
import { goBackInPractice } from "./go-back";
import { joinColleague, openColleagueCode } from "./join-colleague";
import { listMyPractices, seeSituation } from "./list-practices";
import { claimOwnSituation, fillOwnSituation } from "./own-situation";
import { seeColleaguePart } from "./play-colleague";
import { seePracticeHint } from "./practice-hint";
import { claimPracticeReview, savePracticeReview } from "./review-run";
import { seePractice } from "./see-practice";
import { readPracticeForModel } from "./see-run";
import { seeTeamPractice } from "./see-team";
import { settlePracticeLine } from "./settle-line";
import { listMyShown, seeWhoToShow, showPractice, takePracticeBack } from "./show-practice";
import { answerShownPractice, listShownToMe, seeShownPractice } from "./shown-to-me";
import {
  addReadySituation,
  listSituations,
  openSituation,
  saveSituationPage,
  seeSituationPage,
} from "./situations";
import { startPractice } from "./start-practice";
import { askSituationTest } from "./test-situation";
import { openTry } from "./try-situation";

export const PRACTICE_CAPABILITIES: readonly TeamsCapability[] = [
  addReadySituation,
  answerShownPractice,
  askSituationTest,
  claimSituation,
  keepSituation,
  listShownToMe,
  listSituations,
  openSituation,
  saveSituationPage,
  seeShownPractice,
  seeSituationPage,
  seeTeamPractice,
];

export const OWN_PRACTICE_CAPABILITIES: readonly OwnCapability[] = [
  claimCallDoor,
  claimOwnSituation,
  claimPracticeAnswer,
  claimPracticeLine,
  claimPracticeReview,
  deletePractice,
  dropPracticeLine,
  endPractice,
  fillOwnSituation,
  goBackInPractice,
  joinColleague,
  keepDoorWords,
  listMyPractices,
  listMyShown,
  openColleagueCode,
  openTry,
  readCallPerson,
  readPracticeForModel,
  releasePracticeAnswer,
  releasePracticeLine,
  savePracticeAnswer,
  savePracticeReview,
  saveSaidOnCall,
  seeColleaguePart,
  seePractice,
  seePracticeHint,
  seeSituation,
  seeWhatToShow,
  seeWhoToShow,
  settlePracticeLine,
  showPractice,
  startPractice,
  takePracticeBack,
];
