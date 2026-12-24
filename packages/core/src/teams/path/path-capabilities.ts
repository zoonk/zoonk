import { type OwnCapability, type TeamsCapability } from "../access/define-teams-capability";
import { sayAway } from "../people/say-away";
import { changeBuddy } from "./change-buddy";
import { changePath } from "./change-path";
import { answerForNewPerson, answerForWhoTheyLead, seeNewPeopleToMe } from "./for-new-people";
import { givePath, stopPath } from "./give-path";
import { dropPath, makePath } from "./make-path";
import { seeMyMonth } from "./my-month";
import { listNewPeople, seeFirstMonth } from "./see-first-month";
import { listPaths, seePath } from "./see-paths";

/** Somebody new: the month they get, and what whoever leads them does. */
export const PATH_CAPABILITIES: readonly TeamsCapability[] = [
  answerForWhoTheyLead,
  changeBuddy,
  changePath,
  dropPath,
  givePath,
  listNewPeople,
  listPaths,
  makePath,
  sayAway,
  seeFirstMonth,
  seePath,
  stopPath,
];

export const OWN_PATH_CAPABILITIES: readonly OwnCapability[] = [
  answerForNewPerson,
  seeMyMonth,
  seeNewPeopleToMe,
];
