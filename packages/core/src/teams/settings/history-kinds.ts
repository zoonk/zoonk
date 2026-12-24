/**
 * What the page of a company's history has words for: changes, by their capability's name, and what we do by
 * ourselves. A test fails on a change that isn't here, and the app doesn't compile until it says it.
 */
export const HISTORY_KINDS = [
  "applyPeopleList",
  "approvePeople",
  "askOwnerToPay",
  "bringBackPerson",
  "changeCompanySettings",
  "changeGroupPeople",
  "changeNoticeLine",
  "changeRole",
  "declinePeople",
  "inviteAgain",
  "makeGroup",
  "makeJoinLink",
  "markClosed",
  "openAgain",
  "openCompany",
  "ownerByDomain",
  "recordPlanChange",
  "renameGroup",
  "sendNotice",
  "setAiLimit",
  "stopJoinLink",
  "switchUse",
  "takeOutPerson",
  "undoPeopleList",
] as const;

export type HistoryKind = (typeof HISTORY_KINDS)[number];

/** Kept, and left out of the page: a step on the way to a change that has its own line. */
export const SILENT_KINDS: readonly string[] = ["startPeopleList"];
