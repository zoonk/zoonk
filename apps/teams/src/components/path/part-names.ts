import { type PathPart } from "@zoonk/core/teams/path/path-parts";
import { useExtracted } from "next-intl";

/** What each part of a first month is called, for whoever writes it and whoever is in it. */
export function usePartNames(): Record<PathPart, string> {
  const t = useExtracted();

  return {
    before: t({
      description:
        "Part of a new person's first month at work: what's made ready before they come.",
      message: "Before day one",
    }),
    dayOne: t({ description: "Part of a new person's first month at work.", message: "Day one" }),
    monthOne: t({
      description: "Part of a new person's first month at work: after the first week.",
      message: "Month one",
    }),
    weekOne: t({ description: "Part of a new person's first month at work.", message: "Week one" }),
  };
}
