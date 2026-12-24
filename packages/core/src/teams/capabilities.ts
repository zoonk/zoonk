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
import { changeGroupPeople } from "./people/change-group-people";
import { changeRole } from "./people/change-role";
import { listGroups, makeGroup, renameGroup } from "./people/groups";
import { listPeople } from "./people/list-people";
import { seeMyPlace } from "./people/see-my-place";
import { bringBackPerson, takeOutPerson } from "./people/take-out";
import { seeMyProofFolder, seeProofFolder } from "./proof/proof-files";
import { excusePerson } from "./required/excuse";
import { answerLawQuestion, readLawList } from "./required/law-list";
import { listRequired } from "./required/list-required";
import { readRequired } from "./required/read-required";
import { addSignedSheet, recordTaught } from "./required/record-taught";
import { saveLawPart, setUpLaws } from "./required/set-up-laws";
import { seeMyWork } from "./work/see-my-work";

/**
 * Everything somebody can see or change for a company. Its AI, its files and the tests that catch a leak run over
 * it. One without a case in `_test-utils/capability-cases.ts` fails there.
 */
export const TEAMS_CAPABILITIES: readonly TeamsCapability[] = [
  addSignedSheet,
  answerLawQuestion,
  bringBackPerson,
  changeGroupPeople,
  changeRole,
  excusePerson,
  listGroups,
  listPeople,
  listRequired,
  makeGroup,
  readLawList,
  readRequired,
  recordTaught,
  renameGroup,
  saveLawPart,
  seeProofFolder,
  setUpLaws,
  takeOutPerson,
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
  seeMyProofFolder,
  seeMyWork,
  seePractice,
  settlePracticeLine,
  startPractice,
];
