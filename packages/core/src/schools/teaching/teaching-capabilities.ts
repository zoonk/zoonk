import { type SchoolCapability } from "../access/define-school-capability";
import { listOwnItem, listOwnItems } from "../library/list-own-items";
import { answerNewerPlan, changePlan, undoPlanChange } from "./change-plan";
import { listTeaching } from "./list-teaching";
import { answerPlan, listPlansToRead, sendPlans } from "./review-plans";
import { movePlan, removePlan, savePlans } from "./save-plan";
import { seeClassToPlan, seePlan } from "./see-plan";
import { seeStanding } from "./see-standing";

/** The library, and the classes planned from it. */
export const TEACHING_CAPABILITIES: readonly SchoolCapability[] = [
  answerNewerPlan,
  answerPlan,
  changePlan,
  listOwnItem,
  listOwnItems,
  listPlansToRead,
  listTeaching,
  movePlan,
  removePlan,
  savePlans,
  seeClassToPlan,
  seePlan,
  seeStanding,
  sendPlans,
  undoPlanChange,
];
