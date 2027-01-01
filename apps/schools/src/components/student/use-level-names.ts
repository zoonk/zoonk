import { type SkillLevel } from "@zoonk/core/schools/skills/skill-level";
import { useExtracted } from "next-intl";

/** What each level of a skill is called, for one student or for many. */
export function useLevelNames(): Record<SkillLevel, string> {
  const t = useExtracted();

  return {
    gettingThere: t({
      description: "[skill-level] A student got about half of the last questions on a skill right.",
      message: "Getting there",
    }),
    knows: t({
      description: "[skill-level] A student got most of the last questions on a skill right.",
      message: "Knows it",
    }),
    needsHand: t({
      description: "[skill-level] A student got most of the last questions on a skill wrong.",
      message: "Needs a hand",
    }),
  };
}
