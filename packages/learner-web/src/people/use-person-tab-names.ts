import { useExtracted } from "next-intl";
import { type PersonTab } from "./person-tab-list";

export function usePersonTabNames(): Record<PersonTab, string> {
  const t = useExtracted();

  return {
    experience: t({
      description: "A tab on somebody's page: where they worked and studied.",
      message: "Experience",
    }),
    interests: t({
      description: "A tab on somebody's page: what they like to read, watch, listen to and do.",
      message: "Interests",
    }),
    projects: t({
      description: "A tab on somebody's page: the work they made.",
      message: "Projects",
    }),
    skills: t({ description: "A tab on somebody's page: what they can do.", message: "Skills" }),
  };
}
