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
import { give } from "./giving/give";
import { listTargets, previewGiving } from "./giving/preview-giving";
import { seeGroup } from "./giving/see-group";
import { stopGiving } from "./giving/stop-giving";
import { approvePeople, declinePeople, listWaitingPeople } from "./joining/answer-people";
import { applyPeopleList } from "./joining/apply-people-list";
import { listJoinLinks, makeJoinLink, stopJoinLink } from "./joining/join-links";
import { listPeopleLists, readPeopleList, startPeopleList } from "./joining/people-list";
import { undoPeopleList } from "./joining/undo-people-list";
import { countAlone } from "./lessons/count-alone";
import { finishLesson } from "./lessons/finish-lesson";
import { answerLesson, keepClock, keepPlace, openLesson } from "./lessons/play-lesson";
import { answerReturn, seeReturns } from "./lessons/returns";
import { sayItHelped } from "./lessons/say-it-helped";
import { seeCourse } from "./lessons/see-course";
import { seeLesson } from "./lessons/see-lesson";
import { changeWorkingHours, seeWorkingHours } from "./messages/change-working-hours";
import { setAiLimit, switchUse } from "./money/change-ai";
import { seeAi, seeBill } from "./money/see-bill";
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
import { seeLawChange, tellLawChange } from "./required/law-changes";
import { answerLawQuestion, readLawList } from "./required/law-list";
import { listRequired } from "./required/list-required";
import { answerQuestionToMe, askAboutTraining, seeQuestionsToMe } from "./required/questions";
import { readRequired } from "./required/read-required";
import { addSignedSheet, recordTaught } from "./required/record-taught";
import { saveLawPart, setUpLaws } from "./required/set-up-laws";
import { listEverythingGiven, listPaidMinutes } from "./results/files";
import { seeHome } from "./results/see-home";
import { seeMyTeam } from "./results/see-my-team";
import { openPerson, seePerson } from "./results/see-person";
import { listProgress, seeProgress } from "./results/see-progress";
import { seeResults } from "./results/see-results";
import { writeToPeople } from "./results/write-to-people";
import { seeAnswer, startLanguage, tickWork } from "./today/do-it";
import { seeMyCourses } from "./today/see-my-courses";
import { seeToday } from "./today/see-today";
import { seeMyWork } from "./work/see-my-work";

/**
 * Everything somebody can see or change for a company. Its AI, its files and the tests that catch a leak run over
 * it. One without a case in `_test-utils/capability-cases.ts` or `own-cases.ts` fails there.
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
  changeWorkingHours,
  correctProof,
  declinePeople,
  excusePerson,
  give,
  listEverythingGiven,
  listGroups,
  listInspectorLinks,
  listJoinLinks,
  listPaidMinutes,
  listPeople,
  listPeopleLists,
  listProgress,
  listRequired,
  listSentCertificates,
  listTargets,
  listWaitingPeople,
  makeGroup,
  makeInspectorLink,
  makeJoinLink,
  openPerson,
  previewGiving,
  readCompanySettings,
  readInspectorFile,
  readLawList,
  readPastTraining,
  readPeopleList,
  readRequired,
  recordTaught,
  renameGroup,
  saveLawPart,
  seeAi,
  seeBill,
  seeGroup,
  seeHome,
  seeLawChange,
  seeMyTeam,
  seePerson,
  seeProgress,
  seeProofFolder,
  seeResults,
  seeWorkingHours,
  setAiLimit,
  setUpLaws,
  startPastTraining,
  startPeopleList,
  stopGiving,
  stopInspectorLink,
  stopJoinLink,
  switchUse,
  takeOutPerson,
  tellLawChange,
  undoPastTraining,
  undoPeopleList,
  writeToPeople,
];

/** Everything somebody can see or do of their own at a company. */
export const OWN_CAPABILITIES: readonly OwnCapability[] = [
  answerLesson,
  answerQuestionToMe,
  answerReturn,
  askAboutTraining,
  claimPracticeLine,
  claimPracticeReview,
  countAlone,
  dropPracticeLine,
  endPractice,
  finishLesson,
  goBackInPractice,
  keepClock,
  keepPlace,
  openLesson,
  readPracticeForModel,
  savePracticeAnswer,
  savePracticeReview,
  sayItHelped,
  seeAnswer,
  seeCourse,
  seeLesson,
  seeMyCertificates,
  seeMyCourses,
  seeMyPlace,
  seeMyProofFolder,
  seeMyWork,
  seePractice,
  seeQuestionsToMe,
  seeReturns,
  seeToday,
  seeWhatsLeft,
  sendCertificate,
  settlePracticeLine,
  signPolicy,
  startLanguage,
  startPractice,
  tickWork,
];
