import { getExtracted } from "next-intl/server";
import { type TabName } from "./tabs";

// copied-on-purpose: this app takes nothing from the learner's packages, so its pages stay small.
export async function getTabTitles(): Promise<Record<TabName, string>> {
  const t = await getExtracted();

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
