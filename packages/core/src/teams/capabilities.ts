import { savePracticeAnswer } from "../practice/answer-line";
import { claimPracticeLine } from "../practice/claim-line";
import { dropPracticeLine } from "../practice/drop-line";
import { endPractice } from "../practice/end-practice";
import { goBackInPractice } from "../practice/go-back";
import { claimPracticeReview, savePracticeReview } from "../practice/review-run";
import { seePractice } from "../practice/see-practice";
import { readPracticeForModel } from "../practice/see-run";
import { settlePracticeLine } from "../practice/settle-line";
import { startPractice } from "../practice/start-practice";
import { type OwnCapability, type TeamsCapability } from "./access/define-teams-capability";
import { changeCompanySettings, readCompanySettings } from "./company/change-company";
import { approvePeople, declinePeople, listWaitingPeople } from "./joining/answer-people";
import { applyPeopleList } from "./joining/apply-people-list";
import { listJoinLinks, makeJoinLink, stopJoinLink } from "./joining/join-links";
import { listPeopleLists, readPeopleList, startPeopleList } from "./joining/people-list";
import { undoPeopleList } from "./joining/undo-people-list";
import { setAiLimit, switchUse } from "./money/change-ai";
import { askOwnerToPay, recordPlanChange } from "./money/change-plan";
import { seeAi, seeBill } from "./money/see-bill";
import { seeOffer } from "./money/see-offer";
import { changeGroupPeople } from "./people/change-group-people";
import { changeRole } from "./people/change-role";
import { listGroups, makeGroup, renameGroup } from "./people/groups";
import { listPeople } from "./people/list-people";
import { seeMyPlace } from "./people/see-my-place";
import { bringBackPerson, takeOutPerson } from "./people/take-out";
import { seeMyWork } from "./work/see-my-work";

/**
 * Everything somebody can see or change for a company. Its AI, its files and the tests that catch a leak run over
 * it. One without a case in `_test-utils/capability-cases.ts` fails there.
 */
export const TEAMS_CAPABILITIES: readonly TeamsCapability[] = [
  applyPeopleList,
  approvePeople,
  askOwnerToPay,
  bringBackPerson,
  changeCompanySettings,
  changeGroupPeople,
  changeRole,
  declinePeople,
  listGroups,
  listJoinLinks,
  listPeople,
  listPeopleLists,
  listWaitingPeople,
  makeGroup,
  makeJoinLink,
  readCompanySettings,
  readPeopleList,
  recordPlanChange,
  renameGroup,
  seeAi,
  seeBill,
  seeOffer,
  setAiLimit,
  startPeopleList,
  stopJoinLink,
  switchUse,
  takeOutPerson,
  undoPeopleList,
];

/** Everything somebody can see or do of their own at a company. */
export const OWN_CAPABILITIES: readonly OwnCapability[] = [
  claimPracticeLine,
  claimPracticeReview,
  dropPracticeLine,
  endPractice,
  goBackInPractice,
  readPracticeForModel,
  savePracticeAnswer,
  savePracticeReview,
  seeMyPlace,
  seeMyWork,
  seePractice,
  settlePracticeLine,
  startPractice,
];
