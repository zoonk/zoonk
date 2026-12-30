"use client";

import { type GoalNumber } from "@zoonk/core/plans/goal-number-contract";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { GoalPercentText } from "./goal-percent";
import { getPosition } from "./road-line";
import { type RoadPlaces } from "./road-places";
import { type RoadCenter, type RoadReach, getPlaceClass } from "./road-widths";

/**
 * The learner's buddy where they are on the road, with how much of the goal is done beside it: ahead
 * of it, or behind where the page's edge can be near: at the flag, and while an earlier stage is open.
 */
export function RoadBuddy({
  arrives,
  buddy,
  center,
  progress,
  reach,
  stands,
}: {
  arrives: boolean;
  buddy: LearnBuddy | null;
  center: RoadCenter;
  progress?: GoalNumber | null;
  reach: RoadReach;
  stands: NonNullable<RoadPlaces["buddy"]>;
}) {
  const shown = getPlaceClass({ center, offset: stands.offset, reach });
  const isOnRoad = stands.on !== "stage";
  const isPercentBehind = stands.on === "flag" || stands.offset > 0;

  const style: CSSPropertiesWithVariables = {
    "--travel-y": isOnRoad ? "-1.225em" : "0.25em",
    bottom: isOnRoad ? "1.9em" : "3.375em",
    insetInlineStart: getPosition(stands.offset),
  };

  return (
    shown && (
      <span
        className={cn(
          "pointer-events-none absolute z-2 w-0 justify-center",
          shown,
          arrives && "animate-travel",
        )}
        style={style}
      >
        <BuddyArt
          buddy={buddy}
          expression="happy"
          fit="ink"
          reaction={arrives ? { act: "hop" } : undefined}
        />
        {progress && progress.total > 0 && (
          // Level with its face, over the glow around a fight or a call that's next.
          <GoalPercentText
            className="absolute leading-none"
            progress={progress}
            style={{
              bottom: "2.125em",
              fontSize: "1.125em",
              [isPercentBehind ? "insetInlineEnd" : "insetInlineStart"]: "1.625em",
            }}
          />
        )}
      </span>
    )
  );
}
