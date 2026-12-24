import { savePracticeAnswer } from "../practice/answer-line";
import { seeWhatToShow } from "../practice/asked-to-show";
import { claimPracticeLine } from "../practice/claim-line";
import { claimSituation, keepSituation } from "../practice/company-situation";
import { deletePractice } from "../practice/delete-practice";
import { dropPracticeLine } from "../practice/drop-line";
import { endPractice } from "../practice/end-practice";
import { goBackInPractice } from "../practice/go-back";
import { listMyPractices, seeSituation } from "../practice/list-practices";
import { claimOwnSituation, fillOwnSituation } from "../practice/own-situation";
import { seeColleaguePart } from "../practice/play-colleague";
import { claimPracticeReview, savePracticeReview } from "../practice/review-run";
import { seePractice } from "../practice/see-practice";
import { readPracticeForModel } from "../practice/see-run";
import { seeTeamPractice } from "../practice/see-team";
import { settlePracticeLine } from "../practice/settle-line";
import {
  listMyShown,
  seeWhoToShow,
  showPractice,
  takePracticeBack,
} from "../practice/show-practice";
import { answerShownPractice, listShownToMe, seeShownPractice } from "../practice/shown-to-me";
import {
  addReadySituation,
  listSituations,
  openSituation,
  saveSituationPage,
  seeSituationPage,
} from "../practice/situations";
import { startPractice } from "../practice/start-practice";
import { askSituationTest } from "../practice/test-situation";
import { type OwnCapability, type TeamsCapability } from "./access/define-teams-capability";
import { changeCompanySettings, readCompanySettings } from "./company/change-company";
import { seeDayOne } from "./company/day-one";
import { changeWhoLearnsAlone, seeWhoLearnsAlone } from "./cover/who-learns-alone";
import { markClosed, openAgain, seeClosing } from "./data/close-company";
import { listCourseWords, listEveryProof } from "./data/take-out";
import { give } from "./giving/give";
import { listGiveable } from "./giving/list-giveable";
import { listTargets, previewGiving } from "./giving/preview-giving";
import { seeGroup } from "./giving/see-group";
import { stopGiving } from "./giving/stop-giving";
import { approvePeople, declinePeople, listWaitingPeople } from "./joining/answer-people";
import { applyPeopleList } from "./joining/apply-people-list";
import { listJoinLinks, makeJoinLink, stopJoinLink } from "./joining/join-links";
import { listPeopleLists, readPeopleList, startPeopleList } from "./joining/people-list";
import { undoPeopleList } from "./joining/undo-people-list";
import { changeLastDay, seePlace } from "./leaving/change-last-day";
import { seeLeaving } from "./leaving/see-leaving";
import { saveMark, startMark } from "./lessons/answer-given";
import { startHelp } from "./lessons/ask-help";
import { countAlone } from "./lessons/count-alone";
import { finishLesson } from "./lessons/finish-lesson";
import { answerLesson, keepClock, keepPlace, openLesson } from "./lessons/play-lesson";
import { answerReturn, seeReturns } from "./lessons/returns";
import { sayItHelped } from "./lessons/say-it-helped";
import { seeCourse } from "./lessons/see-course";
import { seeLesson } from "./lessons/see-lesson";
import { seeLessonFile } from "./lessons/see-lesson-file";
import { changeWorkingHours, seeWorkingHours } from "./messages/change-working-hours";
import { setAiLimit, switchUse } from "./money/change-ai";
import { askOwnerToPay, authorizePayer, recordPlanChange } from "./money/change-plan";
import { seeAi, seeBill } from "./money/see-bill";
import { seeOffer } from "./money/see-offer";
import { answerNote, listNotes, seeNote, seeNotePhoto } from "./notes/answer-notes";
import { openNotePhoto, sayItsWrong, seeWhoKeeps } from "./notes/say-its-wrong";
import { changeGroupPeople } from "./people/change-group-people";
import { changeRole } from "./people/change-role";
import { listGroups, makeGroup, renameGroup } from "./people/groups";
import { inviteAgain } from "./people/invite-again";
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
import { seeProofFile, seeSentFile } from "./proof/open-file";
import {
  addPastTraining,
  listPastLists,
  readPastTraining,
  startPastTraining,
  undoPastTraining,
} from "./proof/past-training";
import { seeMyProofFolder, seeProofFolder } from "./proof/proof-files";
import { startReadingPhoto } from "./proof/read-certificate-photo";
import {
  answerCertificate,
  listSentCertificates,
  seeMyCertificates,
  sendCertificate,
} from "./proof/sent-certificates";
import { changeLawCourse } from "./required/change-law-course";
import { excusePerson } from "./required/excuse";
import { seeWhatsLeft, signPolicy } from "./required/finish-mine";
import { seeLawChange, tellLawChange } from "./required/law-changes";
import { answerLawQuestion, readLawList } from "./required/law-list";
import { listRequired } from "./required/list-required";
import { answerQuestionToMe, askAboutTraining, seeQuestionsToMe } from "./required/questions";
import { readRequired } from "./required/read-required";
import { readSheets } from "./required/read-sheets";
import { addSignedSheet, recordTaught } from "./required/record-taught";
import { saveLawPart, setUpLaws } from "./required/set-up-laws";
import { listEverythingGiven, listPaidMinutes } from "./results/files";
import { sayStillRight } from "./results/say-still-right";
import { seeHome } from "./results/see-home";
import { seeMyTeam } from "./results/see-my-team";
import { openPerson, seePerson } from "./results/see-person";
import { listProgress, seeProgress } from "./results/see-progress";
import { seeResults } from "./results/see-results";
import { writeToPeople } from "./results/write-to-people";
import { readHistory } from "./settings/history";
import { changeNoticeLine, readNotice, sendNotice } from "./settings/notice";
import { markNoticeRead, seeNotice } from "./settings/own-notice";
import { listRolePeople, listRoles } from "./settings/roles";
import { seeAnswer, startLanguage, tickWork } from "./today/do-it";
import { seeMyCourses } from "./today/see-my-courses";
import { seeToday } from "./today/see-today";
import { TRAINING_CAPABILITIES } from "./trainings/training-capabilities";
import { seeMyWork } from "./work/see-my-work";

/**
 * Everything somebody can see or change for a company. Its AI, its files and the tests that catch a leak run over
 * it. One without a case in `_test-utils/capability-cases.ts` or `own-cases.ts` fails there.
 */
export const TEAMS_CAPABILITIES: readonly TeamsCapability[] = [
  ...TRAINING_CAPABILITIES,
  addPastTraining,
  addReadySituation,
  addSignedSheet,
  answerCertificate,
  answerLawQuestion,
  answerShownPractice,
  applyPeopleList,
  approvePeople,
  askOwnerToPay,
  askSituationTest,
  authorizePayer,
  bringBackPerson,
  changeCompanySettings,
  changeGroupPeople,
  changeLastDay,
  changeLawCourse,
  changeNoticeLine,
  changeRole,
  changeWhoLearnsAlone,
  changeWorkingHours,
  claimSituation,
  correctProof,
  declinePeople,
  excusePerson,
  give,
  inviteAgain,
  keepSituation,
  listCourseWords,
  listEveryProof,
  listEverythingGiven,
  listGiveable,
  listGroups,
  listInspectorLinks,
  listJoinLinks,
  listPaidMinutes,
  listPastLists,
  listPeople,
  listPeopleLists,
  listProgress,
  listRequired,
  listRolePeople,
  listRoles,
  listSentCertificates,
  listShownToMe,
  listSituations,
  listTargets,
  listWaitingPeople,
  makeGroup,
  makeInspectorLink,
  makeJoinLink,
  markClosed,
  openAgain,
  openPerson,
  openSituation,
  previewGiving,
  readCompanySettings,
  readHistory,
  readInspectorFile,
  readLawList,
  readNotice,
  readPastTraining,
  readPeopleList,
  readRequired,
  readSheets,
  recordPlanChange,
  recordTaught,
  renameGroup,
  saveLawPart,
  saveSituationPage,
  seeAi,
  seeBill,
  seeClosing,
  seeDayOne,
  seeGroup,
  sayStillRight,
  seeHome,
  seeLawChange,
  seeMyTeam,
  seeOffer,
  seePerson,
  seePlace,
  seeProgress,
  seeProofFile,
  seeProofFolder,
  seeResults,
  seeSentFile,
  seeShownPractice,
  seeSituationPage,
  seeTeamPractice,
  seeWhoLearnsAlone,
  seeWorkingHours,
  sendNotice,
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
  claimOwnSituation,
  deletePractice,
  fillOwnSituation,
  listMyShown,
  seeColleaguePart,
  seeWhatToShow,
  seeWhoToShow,
  showPractice,
  takePracticeBack,
  answerLesson,
  answerNote,
  answerReturn,
  claimPracticeLine,
  claimPracticeReview,
  countAlone,
  dropPracticeLine,
  endPractice,
  finishLesson,
  goBackInPractice,
  listMyPractices,
  keepClock,
  keepPlace,
  listNotes,
  openLesson,
  openNotePhoto,
  readPracticeForModel,
  savePracticeAnswer,
  savePracticeReview,
  sayItHelped,
  sayItsWrong,
  seeAnswer,
  seeCourse,
  seeLesson,
  seeLessonFile,
  seeMyCourses,
  seeMyPlace,
  seeNote,
  seeNotePhoto,
  seeWhoKeeps,
  seeMyProofFolder,
  seeMyWork,
  seePractice,
  seeSituation,
  seeReturns,
  seeToday,
  settlePracticeLine,
  saveMark,
  startHelp,
  startMark,
  startLanguage,
  startPractice,
  tickWork,
  answerQuestionToMe,
  askAboutTraining,
  seeMyCertificates,
  seeQuestionsToMe,
  seeWhatsLeft,
  sendCertificate,
  signPolicy,
  markNoticeRead,
  seeNotice,
  seeLeaving,
  startReadingPhoto,
];
