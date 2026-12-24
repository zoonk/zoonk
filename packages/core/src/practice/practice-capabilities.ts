import { type OwnCapability, type TeamsCapability } from "../teams/access/define-teams-capability";
import { savePracticeAnswer } from "./answer-line";
import { seeWhatToShow } from "./asked-to-show";
import { claimPracticeLine } from "./claim-line";
import { claimSituation, keepSituation } from "./company-situation";
import { deletePractice } from "./delete-practice";
import { dropPracticeLine } from "./drop-line";
import { endPractice } from "./end-practice";
import { goBackInPractice } from "./go-back";
import { listMyPractices, seeSituation } from "./list-practices";
import { claimOwnSituation, fillOwnSituation } from "./own-situation";
import { seeColleaguePart } from "./play-colleague";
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

/** What whoever writes, leads or runs a company does with its practices. */
export const PRACTICE_TEAMS_CAPABILITIES: readonly TeamsCapability[] = [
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

/** What somebody does with their own. */
export const PRACTICE_OWN_CAPABILITIES: readonly OwnCapability[] = [
  claimOwnSituation,
  claimPracticeLine,
  claimPracticeReview,
  deletePractice,
  dropPracticeLine,
  endPractice,
  fillOwnSituation,
  goBackInPractice,
  listMyPractices,
  listMyShown,
  readPracticeForModel,
  savePracticeAnswer,
  savePracticeReview,
  seeColleaguePart,
  seePractice,
  seeSituation,
  seeWhatToShow,
  seeWhoToShow,
  settlePracticeLine,
  showPractice,
  startPractice,
  takePracticeBack,
];
