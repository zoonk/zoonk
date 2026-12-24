import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";

/** Whether the settings have any page for this person. */
export const canOpenSettings = ({ history, roles, settings }: SchoolAreas) =>
  settings === "change" || roles !== undefined || history !== undefined;
