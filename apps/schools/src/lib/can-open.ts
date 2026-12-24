import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";

/** How the school works is the principal's, and its year is whoever keeps its classes'. */
export const canChangeRules = ({ settings }: SchoolAreas) => settings === "change";
export const canKeepClasses = ({ classes }: SchoolAreas) => classes === "change";
export const canSeeContract = ({ money }: SchoolAreas) => money !== undefined;

/** Whether the settings have any page for this person. */
export const canOpenSettings = (areas: SchoolAreas) =>
  canChangeRules(areas) ||
  canKeepClasses(areas) ||
  canSeeContract(areas) ||
  areas.roles !== undefined ||
  areas.history !== undefined;
