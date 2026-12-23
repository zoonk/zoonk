import { type RequirementPlace } from "../../requirement-contract";

export const UNITED_KINGDOM: RequirementPlace[] = [{ country: "GB" }];
export const ENGLAND_AND_WALES: RequirementPlace[] = [
  { country: "GB", region: "ENG" },
  { country: "GB", region: "WLS" },
];
/** Northern Ireland has its own equality and safety laws. */
export const GREAT_BRITAIN: RequirementPlace[] = [
  ...ENGLAND_AND_WALES,
  { country: "GB", region: "SCT" },
];
