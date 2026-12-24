import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";

/** How the school works is the principal's, and its year is whoever keeps its classes'. */
export const canChangeRules = ({ settings }: SchoolAreas) => settings === "change";
export const canKeepClasses = ({ classes }: SchoolAreas) => classes === "change";
/** Whoever may take the school's records out reads where they are and how long they stay. */
export const canTakeRecords = ({ exports }: SchoolAreas) => exports !== undefined;

export const canSeeContract = ({ money }: SchoolAreas) => money !== undefined;

/** Whether the settings have any page for this person. */
export const canOpenSettings = (areas: SchoolAreas) =>
  canChangeRules(areas) ||
  canKeepClasses(areas) ||
  canSeeContract(areas) ||
  canTakeRecords(areas) ||
  areas.roles !== undefined ||
  areas.history !== undefined;

/** A family has two pages, and nothing on them to look for. */
export const canSearch = ({
  areas = {},
  isStudent = false,
}: {
  areas?: SchoolAreas;
  isStudent?: boolean;
}) => isStudent || Object.keys(areas).length > 0;
