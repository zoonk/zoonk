"use client";

import { BuddyActor } from "@zoonk/ui/components/buddy-actor";
import { cn } from "@zoonk/ui/lib/utils";
import { type BuddyKind } from "@zoonk/utils/buddy";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** One for each table. They're the learner's own friends, so nobody is a color or a number. */
export const TEAM_BUDDIES = [
  "beep",
  "noodle",
  "zu",
  "otto",
] as const satisfies readonly BuddyKind[];

const ROOM_FOR_ONE = 11;

export function TeamBuddy({
  className,
  isHappy = false,
  team,
}: {
  className?: string;
  isHappy?: boolean;
  team: number;
}) {
  return (
    <BuddyActor
      beltColor="black"
      className={className}
      expression={isHappy ? "cheer" : "happy"}
      energy={null}
      kind={TEAM_BUDDIES[team] ?? "beep"}
      label=""
    />
  );
}

/**
 * The tables on their way, each on its own line so none hides another. At the end the flag is where the
 * furthest got, and every buddy celebrates how far theirs came.
 */
export function RaceTrack({
  className,
  isOver = false,
  teams,
}: {
  className?: string;
  isOver?: boolean;
  /** How far each is, from 0 to 1. */
  teams: readonly number[];
}) {
  const t = useExtracted();
  const furthest = Math.max(0, ...teams);

  return (
    <ol
      aria-label={t({
        description: "Tables of a class racing by what they know.",
        message: "Race",
      })}
      className={cn(
        "flex flex-col",
        isOver ? "flex-1 justify-center gap-[2.4cqw]" : "gap-[0.5cqw]",
        className,
      )}
    >
      {teams.map((place, team) => (
        <li
          aria-label={t({
            description: "How far one table got in a race.",
            message: "Table {table, number}: {percent, number}%",
            values: { percent: Math.round(place * 100), table: team + 1 },
          })}
          className="border-foreground/10 relative border-b-[0.35cqw]"
          key={TEAM_BUDDIES[team]}
        >
          <span
            className="block w-fit transition-[margin] duration-700 ease-out motion-reduce:transition-none"
            style={{ marginInlineStart: `${place * (100 - ROOM_FOR_ONE)}%` }}
          >
            <TeamBuddy
              className={isOver ? "h-[9cqw] w-auto" : "h-[4.6cqw] w-auto"}
              isHappy={isOver}
              team={team}
            />
          </span>
          {isOver && place === furthest && furthest > 0 && (
            <FlagIcon
              aria-hidden="true"
              className="absolute bottom-0 size-[4cqw]"
              style={{ insetInlineStart: `${place * (100 - ROOM_FOR_ONE) + ROOM_FOR_ONE - 1}%` }}
            />
          )}
        </li>
      ))}
    </ol>
  );
}
