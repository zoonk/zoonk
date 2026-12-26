import { type Step } from "./make-life";

/**
 * What each kind of step calls, of what the company's people can press. Every other change is tried for what it does to
 * anybody's place and to the plan, and has to do nothing (`only-lives-move.test.ts`).
 */
export const LIVED: Partial<Record<Step["what"], readonly string[]>> = {
  "answer who asked": ["approvePeople", "declinePeople"],
  "bring a list": ["applyPeopleList", "startPeopleList"],
  "bring back": ["bringBackPerson"],
  "change a role": ["changeRole"],
  close: ["markClosed"],
  "join by a link": ["makeJoinLink"],
  "open again": ["openAgain"],
  "say their last day": ["changeLastDay"],
  "say two are one": ["joinPeople"],
  "take out": ["takeOutPerson"],
  "undo a list": ["undoPeopleList"],
};
