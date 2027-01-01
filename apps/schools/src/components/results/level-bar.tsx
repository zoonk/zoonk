"use client";

import { type SkillLevel } from "@zoonk/core/schools/skills/skill-level";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const LEVELS = ["knows", "gettingThere", "needsHand"] as const satisfies readonly SkillLevel[];

const COLORS: Record<SkillLevel, string> = {
  gettingThere: "bg-success/30 text-foreground",
  knows: "bg-success text-foreground dark:text-background contrast-more:text-background",
  needsHand: "bg-kind-review text-foreground dark:text-background contrast-more:text-background",
};

/** What each level is called, for one student or for many. */
export function useLevelNames(): Record<SkillLevel, string> {
  const t = useExtracted();

  return {
    gettingThere: t({
      description: "Of a student and a skill: half of their last answers were right.",
      message: "Getting there",
    }),
    knows: t({
      description: "Of a student and a skill: nearly all of their last answers were right.",
      message: "Knows it",
    }),
    needsHand: t({
      description: "Of a student and a skill: nearly all of their last answers were wrong.",
      message: "Needs a hand",
    }),
  };
}

/** What the three colors are, said once over every bar. */
export function LevelKey() {
  const names = useLevelNames();

  return (
    <ul className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {LEVELS.map((level) => (
        <li className="flex items-center gap-2" key={level}>
          <span aria-hidden="true" className={cn("size-2.5 rounded-full", COLORS[level])} />
          {names[level]}
        </li>
      ))}
    </ul>
  );
}

/** How many of a class stand where on one skill, as parts of one bar with each number in its own. */
export function LevelBar({ counts }: { counts: Record<SkillLevel, number> }) {
  const names = useLevelNames();

  return (
    <span className="flex h-5 w-full gap-0.5 overflow-hidden rounded-full">
      {LEVELS.filter((level) => counts[level] > 0).map((level) => (
        <span
          className={cn(
            "flex min-w-6 items-center justify-center text-xs font-semibold tabular-nums",
            COLORS[level],
          )}
          key={level}
          style={{ flexGrow: counts[level] }}
        >
          <span className="sr-only">{`${names[level]}: `}</span>
          {counts[level]}
        </span>
      ))}
    </span>
  );
}
