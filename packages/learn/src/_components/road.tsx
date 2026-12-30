"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { LearnLink } from "../learn-link";
import { PlaceMark, usePlaceName } from "./road-marks";
import { type RoadPlaces, type RoadStage, getRoadPlaces } from "./road-places";
import { ROAD_CENTER_CLASS, type RoadCenter, getDotsClass, getPlaceClass } from "./road-widths";

export type { RoadStage } from "./road-places";

/** The road is drawn in `em`, so each size only sets its own; both shrink with a very narrow screen. */
const SIZE = {
  page: {
    buddy: "[--buddy-height:5.25em]",
    center: "fifths",
    road: "[--road-gutter:var(--page-gutter,1rem)] h-[8.25em] text-[length:min(1rem,4.6vw)]",
  },
  story: {
    buddy: "[--buddy-height:7em]",
    center: "center",
    road: "[--road-gutter:1em] h-[10.5em] text-[length:min(1.25rem,5.1vw)] lg:text-[length:1.5rem] [@media(height<36em)]:h-[8.5em] [@media(height<36em)]:text-[length:min(0.875rem,5.1vw)]",
  },
} as const satisfies Record<string, { buddy: string; center: RoadCenter; road: string }>;

const FLAG_AT_END = "calc(100cqw - var(--road-gutter) - 0.6875em)";

function getPosition(offset: number): string {
  return `calc(var(--road-center) + ${offset} * var(--road-step))`;
}

function getFlagPosition(flag: number | null): string {
  return flag === null ? FLAG_AT_END : `min(${getPosition(flag)}, ${FLAG_AT_END})`;
}

const MARK_CLASS = "relative grid shrink-0 place-items-center";

const LINK_CLASS =
  "hit-area press focus-visible:outline-ring/50 rounded-full outline-none focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2";

function Line({ arrives, places }: { arrives: boolean; places: RoadPlaces }) {
  const { flag, reached, starts } = places;
  const first = places.places[0]?.offset ?? 0;
  const from = starts ? `max(0px, ${getPosition(first)})` : "0px";
  const end = `calc(${getFlagPosition(flag)} - 1.25em)`;
  const blue = reached === Infinity ? end : `min(${getPosition(reached ?? 0)}, ${end})`;

  return (
    <span
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 h-[4em] mask-l-from-[calc(100%-2.5em)]"
    >
      {[
        { className: "bg-surface-3", key: "ahead", width: end },
        ...(reached === null ? [] : [{ className: "bg-success", key: "behind", width: blue }]),
      ].map(({ className, key, width }) => (
        <span
          className="absolute inset-y-0 inset-s-0 my-auto h-[0.1875em] overflow-hidden forced-color-adjust-none"
          key={key}
          style={{ width }}
        >
          <span
            className={cn("absolute inset-y-0 w-[200cqw]", className, arrives && TRAVELS)}
            style={{ insetInlineStart: starts ? from : "calc(-1 * var(--road-step))" }}
          />
        </span>
      ))}
    </span>
  );
}

const TRAVELS = "animate-travel [--travel-x:var(--road-step)]";

function RoadEnd({
  center,
  daysLeft,
  flag,
}: {
  center: RoadCenter;
  daysLeft?: number;
  flag: number | null;
}) {
  const t = useExtracted();

  // It spans the road over its marks, which take the presses.
  return (
    <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[4em]">
      <span
        aria-hidden="true"
        className={cn(
          "bg-background *:bg-foreground/20 absolute inset-y-0 my-auto h-[0.5em] items-center gap-[0.4375em] ps-[0.1875em] *:rounded-full",
          getDotsClass({ center, flag }),
        )}
        style={{ insetInlineEnd: "calc(var(--road-gutter) + 1.8125em)" }}
      >
        <span className="size-[0.4375em]" />
        <span className="size-[0.3125em]" />
        <span className="size-[0.25em]" />
      </span>
      <span
        className="absolute inset-y-0 grid w-0 place-items-center justify-center"
        style={{ insetInlineStart: getFlagPosition(flag) }}
      >
        <FlagIcon aria-hidden="true" className="size-[1.375em]" />
      </span>
      {daysLeft !== undefined && (
        <span
          className="absolute inset-e-(--road-gutter) top-[calc(50%+1.1em)] text-[0.75em] leading-none font-semibold tabular-nums"
          data-slot="road-days"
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
  size,
  stands,
}: {
  arrives: boolean;
  buddy: LearnBuddy | null;
  center: RoadCenter;
  size: keyof typeof SIZE;
  stands: NonNullable<RoadPlaces["buddy"]>;
}) {
  const shown = getPlaceClass({ center, offset: stands.offset });
  const isOnRoad = stands.on === "road";

  return (
    shown && (
      <span
        className={cn(
          "pointer-events-none absolute z-2 w-0 justify-center",
          shown,
          isOnRoad ? "bottom-[1.9em]" : "bottom-[3.375em]",
          arrives && "animate-travel",
          arrives && (isOnRoad ? "[--travel-y:-1.225em]" : "[--travel-y:0.25em]"),
        )}
        style={{ insetInlineStart: getPosition(stands.offset) }}
      >
        <BuddyArt
          buddy={buddy}
          className={SIZE[size].buddy}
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
 * given and shows as many places as fit. With `hrefFor` each mark opens its stage, and `seen` is the
 * one looked at; without it the road is a picture, which its screen's words say. `arrives` moves it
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
  hrefFor?: (stage: RoadStage) => string;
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
  const placeName = usePlaceName();
  const places = getRoadPlaces({ seen: seen ?? landed, stages, total });
  const moves = arrives && landed === undefined;
  const isOnRoad = places.buddy?.on === "road";
  // Where the buddy stands on the road, it and what it faces share the middle.
  const center = isOnRoad ? "fifths" : SIZE[size].center;
  const isPicture = !hrefFor;

  const marks = places.places.map((place) => {
    const { kind, offset, stage } = place;
    // As a picture, the road can run on under its faded edge; a link there couldn't be pressed.
    const room = isPicture && offset < 0 ? offset + 1 : offset;
    const shown = getPlaceClass({ center, offset: room });
    const isSeen = seen === stage.id && kind === "stage";
    const isShown = isSeen || (offset === 0 && kind === "stage");
    const isLanded = landed === stage.id && kind === "stage";

    const mark = (
      <PlaceMark
        arrives={moves || (arrives && isLanded)}
        isLanded={isLanded}
        isSeen={isSeen}
        place={place}
      />
    );

    return (
      shown && (
        <li
          className={cn(
            "absolute inset-y-0 w-0 place-items-center justify-center",
            shown,
            moves && !(isOnRoad && offset > 0) && TRAVELS,
          )}
          data-stage={stage.id}
          key={`${kind}-${stage.id}`}
          style={{ insetInlineStart: getPosition(offset) }}
        >
          {hrefFor ? (
            <LearnLink
              aria-current={isShown ? "page" : undefined}
              aria-label={placeName(place)}
              className={cn(MARK_CLASS, LINK_CLASS)}
              href={hrefFor(stage)}
              onFocus={onNear && (() => onNear(stage))}
              onMouseEnter={onNear && (() => onNear(stage))}
              onNavigate={
                onOpen &&
                ((event) => {
                  event.preventDefault();
                  onOpen(stage);
                })
              }
              onTouchStart={onNear && (() => onNear(stage))}
              prefetch={onOpen ? false : undefined}
            >
              {mark}
            </LearnLink>
          ) : (
            <span className={MARK_CLASS}>{mark}</span>
          )}
        </li>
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
        SIZE[size].road,
        className,
      )}
      data-slot="road"
    >
      <div
        className={cn(
          "absolute inset-0 [--road-step:min(4.25em,calc((100cqw-var(--road-center)-5em-var(--road-gutter))/var(--road-ahead)))]",
          ROAD_CENTER_CLASS[center],
        )}
      >
        <Line arrives={moves} places={places} />
        <ol
          ref={ref}
          className={cn(
            "absolute inset-x-0 bottom-0 h-[4em]",
            isPicture && "mask-l-from-[calc(100%-1.1em)] mask-l-to-[calc(100%-0.875em)]",
            // What comes into view slides out from behind the dots.
            moves && !isOnRoad && "mask-r-from-[calc(100%-4.75em)] mask-r-to-[calc(100%-4.5em)]",
          )}
        >
          {marks}
        </ol>
        <RoadEnd center={center} daysLeft={daysLeft} flag={places.flag} />
        {places.buddy && (
          <RoadBuddy
            arrives={moves}
            buddy={buddy}
            center={center}
            size={size}
            stands={places.buddy}
          />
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
        SIZE.page.road,
        className,
      )}
      data-slot="road-skeleton"
    >
      <div className={cn("absolute inset-0", ROAD_CENTER_CLASS[SIZE.page.center])}>
        <span className="absolute inset-x-0 bottom-0 grid h-[4em] items-center">
          <span className="bg-surface-3 h-[0.1875em]" />
        </span>
        <span
          className="absolute bottom-0 grid h-[4em] w-0 place-items-center justify-center"
          style={{ insetInlineStart: "var(--road-center)" }}
        >
          <span className="bg-surface-3 size-[2.75em] rounded-full" />
        </span>
      </div>
    </div>
  );
}
