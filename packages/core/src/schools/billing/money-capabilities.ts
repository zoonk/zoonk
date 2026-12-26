import { type SchoolCapability } from "../access/define-school-capability";
import { seeContract } from "../plans/see-contract";
import { changePlan } from "./change-plan";

/** What a school pays, and changing it. */
export const MONEY_CAPABILITIES = [
  changePlan,
  seeContract,
] as const satisfies readonly SchoolCapability[];
