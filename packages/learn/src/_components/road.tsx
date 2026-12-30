"use client";

import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { emSquare } from "./em-square";
import { FLAG_FROM, RoadLine, getFlagPosition, getPosition } from "./road-line";
import { RoadMark } from "./road-mark";
import { LARGE_DISC_SIZE } from "./road-marks";
import { type RoadPlace, type RoadPlaces, type RoadStage, getRoadPlaces } from "./road-places";
import { ROAD_CENTER_CLASS, type RoadCenter, getDotsClass, getPlaceClass } from "./road-widths";

export type { RoadPlace, RoadStage } from "./road-places";

/** The road is drawn in `em`, so each size only sets its own; both shrink with a very narrow screen. */
const SIZE = {
  page: {
    center: "fifths",
    className: "",
    style: {
      "--buddy-height": "5.25em",
      "--road-beside": "2em",
      "--road-gutter": "var(--page-gutter, 1rem)",
      fontSize: "min(1rem, 4.6vw)",
      height: "8.25em",
    },
  },
  story: {
    center: "center",
    className:
      "h-[10.5em] text-[length:min(1.25rem,5.1vw)] lg:text-2xl [@media(height<36em)]:h-[8.5em] [@media(height<36em)]:text-[length:min(0.875rem,5.1vw)]",
    style: {
      "--buddy-height": "7em",
      "--road-beside": "2.375em",
      "--road-gutter": "1em",
      // To the screen's edges, past the story's own margin.
      width: "calc(100% + 2 * min(6vw, 1.5rem))",
    },
  },
} satisfies Record<
  string,
  { center: RoadCenter; className: string; style: CSSPropertiesWithVariables }
>;

const STEP: CSSPropertiesWithVariables = {
  "--road-step":
    "min(4.25em, calc((100cqw - var(--road-center) - 5em - var(--road-gutter)) / var(--road-ahead)))",
};

const DOT_SIZES = ["0.4375em", "0.3125em", "0.25em"];

/** The learner's place and what's next on its turn are larger, so the dots leave it room when it comes last. */
function getDotSizes({ places }: RoadPlaces): readonly string[] {
  const hasLargeAhead = places.some(
    ({ closer, offset, stage }) => offset > 1 && (closer ?? stage).state === "now",
  );

  return hasLargeAhead ? DOT_SIZES.slice(1) : DOT_SIZES;
}

const FLAG_SIZE = 1.375;

/** The marks fade out where the road runs on, and come into view from behind the dots. */
function getMarksMask({ fadesEnd, fadesStart }: { fadesEnd: boolean; fadesStart: boolean }) {
  const start = fadesStart ? "transparent 0.875em, #000 1.1em" : "#000 0";
  const end = fadesEnd ? "#000 calc(100% - 4.75em), transparent calc(100% - 4.5em)" : "#000 100%";

  return fadesStart || fadesEnd ? `linear-gradient(to right, ${start}, ${end})` : undefined;
}

function RoadEnd({
  arrives,
  center,
  daysLeft,
  places,
}: {
  arrives: boolean;
  center: RoadCenter;
  daysLeft?: number;
  places: RoadPlaces;
}) {
  const t = useExtracted();
  const { buddy, flag } = places;

  const flagStyle: CSSPropertiesWithVariables = {
    "--travel-x": buddy?.on === "flag" ? FLAG_FROM : "0px",
    insetInlineStart: getFlagPosition(places),
  };

  // It spans the road over its marks, which take the presses.
  return (
    <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[4em]">
      <span
        aria-hidden="true"
        className={cn(
          "bg-background *:bg-foreground/20 absolute inset-y-0 my-auto items-center *:rounded-full",
          getDotsClass({ center, flag }),
        )}
        style={{
          gap: "0.4375em",
          height: "0.5em",
          insetInlineEnd: "calc(var(--road-gutter) + 1.8125em)",
          paddingInlineStart: "0.1875em",
        }}
      >
        {getDotSizes(places).map((size) => (
          <span key={size} style={{ height: size, width: size }} />
        ))}
      </span>
      <span
        className={cn(
          "absolute inset-y-0 grid w-0 place-items-center justify-center",
          arrives && "animate-travel",
        )}
        style={flagStyle}
      >
        <FlagIcon aria-hidden="true" style={emSquare(FLAG_SIZE)} />
      </span>
      {daysLeft !== undefined && (
        <span
          className="absolute leading-none font-semibold tabular-nums"
          data-slot="road-days"
          style={{
            fontSize: "0.75em",
            insetInlineEnd: "var(--road-gutter)",
            top: "calc(50% + 1.1em)",
          }}
        >
          {t("{count, plural, one {# day} other {# days}}", { count: daysLeft })}
        </span>
      )}
    </span>
  );
}

function RoadBuddy({
  arrives,
  buddy,
  center,
  stands,
}: {
  arrives: boolean;
  buddy: LearnBuddy | null;
  center: RoadCenter;
  stands: NonNullable<RoadPlaces["buddy"]>;
}) {
  const shown = getPlaceClass({ center, offset: stands.offset });
  const isOnRoad = stands.on !== "stage";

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
      </span>
    )
  );
}

/**
 * The learner's plan as a road of numbered stages: done ones behind, theirs with their buddy on it,
 * the Trickster or a call after every group, and the goal's flag at the end. It takes the width it's
 * given and shows as many places as fit. With `hrefFor` its marks open what they are, and `seen` is the
 * stage looked at; without it the road is a picture, which its screen's words say. `arrives` moves it
 * on one place, once, under the buddy's hop, or lands the check of a stage finished ahead (`landed`).
 */
export function Road({
  arrives = false,
  buddy,
  className,
  daysLeft,
  hrefFor,
  landed,
  onNear,
  onOpen,
  ref,
  seen,
  size = "page",
  stages,
  total,
}: {
  arrives?: boolean;
  buddy: LearnBuddy | null;
  className?: string;
  /** For an exam that's near. */
  daysLeft?: number;
  /** Null for a mark that opens nothing. */
  hrefFor?: (place: RoadPlace) => string | null;
  /** A stage just finished ahead of the learner's own: the road is about it, and nobody moves. */
  landed?: RoadStage["id"];
  /** A pointer, a finger or the keyboard is on a stage's mark. */
  onNear?: (stage: RoadStage) => void;
  /** Shows a stage on the page itself, instead of loading its address. */
  onOpen?: (stage: RoadStage) => void;
  /** The list of its marks. */
  ref?: React.Ref<HTMLOListElement>;
  seen?: RoadStage["id"];
  size?: keyof typeof SIZE;
  /** The learner's part of the plan, in order; it can stop before the plan does. */
  stages: readonly RoadStage[];
  /** How many stages the whole plan has. */
  total: number;
}) {
  const t = useExtracted();
  const places = getRoadPlaces({ seen: seen ?? landed, stages, total });
  const moves = arrives && landed === undefined;
  const isOnRoad = places.buddy !== null && places.buddy.on !== "stage";
  // Where the buddy stands on the road, it and what it faces share the middle.
  const center = isOnRoad ? "fifths" : SIZE[size].center;
  const isPicture = !hrefFor;

  const marks = places.places.map((place) => {
    const { kind, offset, stage } = place;
    // As a picture, the road can run on under its faded edge; a link there couldn't be pressed.
    const room = isPicture && offset < 0 ? offset + 1 : offset;
    const shown = getPlaceClass({ center, offset: room });
    const isLanded = landed === stage.id && kind === "stage";

    return (
      shown && (
        <RoadMark
          arrives={moves || (arrives && isLanded)}
          className={shown}
          href={hrefFor?.(place) ?? null}
          isLanded={isLanded}
          isPicture={isPicture}
          isSeen={seen === stage.id && kind === "stage"}
          key={`${kind}-${stage.id}`}
          onNear={onNear}
          onOpen={onOpen}
          place={place}
          travels={moves && !(isOnRoad && offset > 0)}
        />
      )
    );
  });

  const Frame = isPicture ? "div" : "nav";

  return (
    <Frame
      aria-hidden={isPicture || undefined}
      aria-label={isPicture ? undefined : t("Stages")}
      className={cn(
        "@container/road relative w-full shrink-0 overflow-x-clip",
        SIZE[size].className,
        className,
      )}
      data-slot="road"
      style={SIZE[size].style}
    >
      <div className={cn("absolute inset-0", ROAD_CENTER_CLASS[center])} style={STEP}>
        <RoadLine arrives={moves} places={places} />
        <ol
          className="absolute inset-x-0 bottom-0 h-[4em]"
          ref={ref}
          style={{
            maskImage: getMarksMask({ fadesEnd: moves && !isOnRoad, fadesStart: isPicture }),
          }}
        >
          {marks}
        </ol>
        <RoadEnd arrives={moves} center={center} daysLeft={daysLeft} places={places} />
        {places.buddy && (
          <RoadBuddy arrives={moves} buddy={buddy} center={center} stands={places.buddy} />
        )}
      </div>
    </Frame>
  );
}

/** The road's line and the learner's place on it, before their plan is read. */
export function RoadSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "@container/road relative w-full shrink-0 overflow-x-clip",
        SIZE.page.className,
        className,
      )}
      data-slot="road-skeleton"
      style={SIZE.page.style}
    >
      <div className={cn("absolute inset-0", ROAD_CENTER_CLASS[SIZE.page.center])}>
        <span className="absolute inset-x-0 bottom-0 grid h-[4em] items-center">
          <span className="bg-surface-3 h-[0.1875em]" />
        </span>
        <span
          className="absolute bottom-0 grid h-[4em] w-0 place-items-center justify-center"
          style={{ insetInlineStart: "var(--road-center)" }}
        >
          <span className="bg-surface-3 rounded-full" style={emSquare(LARGE_DISC_SIZE)} />
        </span>
      </div>
    </div>
  );
}
