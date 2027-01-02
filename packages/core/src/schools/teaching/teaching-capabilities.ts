import { type SchoolCapability } from "../access/define-school-capability";
import { seeWithoutNames } from "../content/report-content";
import { askQuestions, seeAskedQuestions } from "../library/ask-questions";
import { listOwnItem, listOwnItemNames, listOwnItems } from "../library/list-own-items";
import { askOwnLessonAgain, keepOwnLessons, listOwnLessons } from "../library/own-lessons";
import { answerNewerPlan, changeClassPlan, changePlanLinks, undoPlanChange } from "./change-plan";
import { listTeaching } from "./list-teaching";
import { listOwnVersions } from "./own-versions";
import { planOwnTopic, writePlanWords } from "./plan-own-topic";
import { answerPlan, listPlansToRead, sendPlans } from "./review-plans";
import { movePlan, removePlan, savePlans } from "./save-plan";
import { seeClassToPlan, seePlan } from "./see-plan";
import { seeStanding } from "./see-standing";

/** The library, and the classes planned from it. */
export const TEACHING_CAPABILITIES: readonly SchoolCapability[] = [
  answerNewerPlan,
  answerPlan,
  changeClassPlan,
  changePlanLinks,
  keepOwnLessons,
  listOwnItem,
  listOwnItemNames,
  listOwnItems,
  listOwnLessons,
  listOwnVersions,
  listPlansToRead,
  listTeaching,
  movePlan,
  planOwnTopic,
  removePlan,
  savePlans,
  seeClassToPlan,
  seePlan,
  seeStanding,
  seeWithoutNames,
  sendPlans,
  undoPlanChange,
  writePlanWords,
  askOwnLessonAgain,
  askQuestions,
  seeAskedQuestions,
];
