import { type RequirementPlace } from "../../requirement-contract";

export const UNITED_KINGDOM: RequirementPlace[] = [{ country: "GB" }];
export const ENGLAND: RequirementPlace = { country: "GB", region: "ENG" };
export const WALES: RequirementPlace = { country: "GB", region: "WLS" };
export const SCOTLAND: RequirementPlace = { country: "GB", region: "SCT" };
/** It has its own equality and safety laws, and European food law still holds there. */
export const NORTHERN_IRELAND: RequirementPlace = { country: "GB", region: "NIR" };
export const ENGLAND_AND_WALES: RequirementPlace[] = [ENGLAND, WALES];
export const GREAT_BRITAIN: RequirementPlace[] = [...ENGLAND_AND_WALES, SCOTLAND];
