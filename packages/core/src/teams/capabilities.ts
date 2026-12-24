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
import { changeGroupPeople } from "./people/change-group-people";
import { changeRole } from "./people/change-role";
import { listGroups, makeGroup, renameGroup } from "./people/groups";
import { listPeople } from "./people/list-people";
import { seeMyPlace } from "./people/see-my-place";
import { bringBackPerson, takeOutPerson } from "./people/take-out";
import { correctProof } from "./proof/correct-proof";
import {
  listInspectorLinks,
  makeInspectorLink,
  readInspectorFile,
  stopInspectorLink,
} from "./proof/inspector";
import {
  addPastTraining,
  readPastTraining,
  startPastTraining,
  undoPastTraining,
} from "./proof/past-training";
import { seeMyProofFolder, seeProofFolder } from "./proof/proof-files";
import {
  answerCertificate,
  listSentCertificates,
  seeMyCertificates,
  sendCertificate,
} from "./proof/sent-certificates";
import { excusePerson } from "./required/excuse";
import { seeWhatsLeft, signPolicy } from "./required/finish-mine";
import { answerLawQuestion, readLawList } from "./required/law-list";
import { listRequired } from "./required/list-required";
import { answerQuestionToMe, askAboutTraining, seeQuestionsToMe } from "./required/questions";
import { readRequired } from "./required/read-required";
import { addSignedSheet, recordTaught } from "./required/record-taught";
import { saveLawPart, setUpLaws } from "./required/set-up-laws";
import { seeMyWork } from "./work/see-my-work";

/**
 * Everything somebody can see or change for a company. Its AI, its files and the tests that catch a leak run over
 * it. One without a case in `_test-utils/capability-cases.ts` fails there.
 */
export const TEAMS_CAPABILITIES: readonly TeamsCapability[] = [
  addPastTraining,
  addSignedSheet,
  answerCertificate,
  answerLawQuestion,
  applyPeopleList,
  approvePeople,
  bringBackPerson,
  changeCompanySettings,
  changeGroupPeople,
  changeRole,
  correctProof,
  declinePeople,
  excusePerson,
  listGroups,
  listInspectorLinks,
  listJoinLinks,
  listPeople,
  listPeopleLists,
  listRequired,
  listSentCertificates,
  listWaitingPeople,
  makeGroup,
  makeInspectorLink,
  makeJoinLink,
  readCompanySettings,
  readInspectorFile,
  readLawList,
  readPastTraining,
  readPeopleList,
  readRequired,
  recordTaught,
  renameGroup,
  saveLawPart,
  seeProofFolder,
  setUpLaws,
  startPastTraining,
  startPeopleList,
  stopInspectorLink,
  stopJoinLink,
  takeOutPerson,
  undoPastTraining,
  undoPeopleList,
];

/** Everything somebody can see or do of their own at a company. */
export const OWN_CAPABILITIES: readonly OwnCapability[] = [
  answerQuestionToMe,
  askAboutTraining,
  claimPracticeLine,
  claimPracticeReview,
  dropPracticeLine,
  endPractice,
  goBackInPractice,
  readPracticeForModel,
  savePracticeAnswer,
  savePracticeReview,
  seeMyCertificates,
  seeMyPlace,
  seeMyProofFolder,
  seeMyWork,
  seePractice,
  seeQuestionsToMe,
  seeWhatsLeft,
  sendCertificate,
  settlePracticeLine,
  signPolicy,
  startPractice,
];
