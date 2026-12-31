"use client";

import { type ClassGoal } from "@zoonk/core/schools/goal/class-goal";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { TEAM_BUDDIES, TeamBuddy } from "../room/race-track";

const WALK = "min-w-0 transition-[flex-grow] duration-700 ease-out motion-reduce:transition-none";

/**
 * What a class does together this week: four buddies on one line, going to one flag. It has no number, no name and
 * no days left, so nobody can be behind.
 */
export function ClassGoalLine({
  className,
  goal: { share },
  hasBuddies = true,
  isOnWall = false,
  isQuiet = false,
}: {
  className?: string;
  goal: ClassGoal;
  /** False from 13 up, where the bar and the flag say it. */
  hasBuddies?: boolean;
  /** Sized by the wall it's on, for a back row. */
  isOnWall?: boolean;
  /** Its title is only read aloud, on a page that shows what it is. */
  isQuiet?: boolean;
}) {
  const t = useExtracted();
  const isThere = share === 1;

  return (
    <PageSection
      className={cn(isOnWall && "justify-center gap-[3cqw]", className)}
      data-slot="class-goal"
    >
      <PageSectionTitle
        className={cn(
          isOnWall && "text-[4.6cqw] leading-none tracking-tight",
          isQuiet && "sr-only",
        )}
      >
        {isThere
          ? t({
              description: "A whole class got to what it was doing together this week.",
              message: "Our class did it!",
            })
          : t({
              description: "Above how far a school class is with what it does together this week.",
              message: "Our class this week",
            })}
      </PageSectionTitle>
      <div>
        <span className="sr-only">{t("{share, number, percent} done", { share })}</span>
        <div aria-hidden="true" className="flex items-end">
          <span className={WALK} style={{ flexBasis: 0, flexGrow: share }} />
          <span
            className={cn("flex shrink-0 items-end", isOnWall ? "space-x-[-1cqw]" : "-space-x-1.5")}
          >
            {(hasBuddies ? TEAM_BUDDIES : []).map((kind, index) => (
              <TeamBuddy
                className={isOnWall ? "h-[13cqw] w-auto" : "h-14 w-auto"}
                isHappy={isThere}
                key={kind}
                team={index}
              />
            ))}
          </span>
          <span className={WALK} style={{ flexBasis: 0, flexGrow: 1 - share }} />
          <FlagIcon className={cn("shrink-0", isOnWall ? "size-[5cqw]" : "size-6")} />
        </div>
        <Meter className={cn(isOnWall && "h-[1.2cqw]")}>
          <MeterFill
            className="bg-success transition-[width] duration-700 ease-out motion-reduce:transition-none"
            share={share}
          />
        </Meter>
      </div>
    </PageSection>
  );
}
