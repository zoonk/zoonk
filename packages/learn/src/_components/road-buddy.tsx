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

type Stands = NonNullable<RoadPlaces["buddy"]>;

/** At the flag, right before it, or two places past the stage that's open, the page's edge can be near. */
function isNearEdge({
  reach: { behind, flag },
  stands: { offset, on },
}: {
  reach: RoadReach;
  stands: Stands;
}): boolean {
  const isFirst = behind !== null && behind + offset === 0;
  return on === "flag" || offset > 1 || (flag === offset + 1 && !isFirst);
}

/**
 * The learner's buddy where they are on the road, saying how much of the goal is done: ahead of it,
 * or behind where there may be no room.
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
  stands: Stands;
}) {
  const shown = getPlaceClass({ center, offset: stands.offset, reach });
  const isOnRoad = stands.on !== "stage";
  const isPercentBehind = isNearEdge({ reach, stands });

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
          // A chat's bubble, its small corner toward who says it, over the glow around what's next.
          <GoalPercentText
            className="bg-success/15 absolute leading-none"
            progress={progress}
            style={{
              [isPercentBehind ? "insetInlineEnd" : "insetInlineStart"]: "2.3em",
              borderRadius: isPercentBehind ? "1em 1em 0.25em" : "1em 1em 1em 0.25em",
              bottom: "2.5em",
              fontSize: "0.875em",
              padding: "0.5em 0.75em",
            }}
          />
        )}
      </span>
    )
  );
}
