"use client";

import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindIcon } from "./kind-tile";
import { type RoadPlace, type RoadStage } from "./road-places";

const HOP_LANDS_BEATS = 2.5;

/** When the buddy's hop lands: what changes under it, and the number it changes, wait for this. */
export const HOP_LANDS_MS = HOP_LANDS_BEATS * BEAT_MS;

const LANDS = { animationDelay: `${HOP_LANDS_MS}ms` };

const LARGE_DISC = "bg-success text-background ring-success/25 size-[2.75em] ring-[0.375em]";

const DISC = {
  ahead:
    "bg-background text-foreground ring-foreground/30 size-[2.25em] ring-1 ring-inset contrast-more:ring-foreground",
  done: "bg-success text-background size-[2.25em]",
  landed: LARGE_DISC,
  now: LARGE_DISC,
  seen: "bg-background text-foreground ring-foreground size-[2.75em] ring-2 ring-inset",
} as const;

/** From here a number is wider than its disc at the usual size. */
export const WIDE_NUMBER = 1000;

function getNumberSize({ isLarge, number }: { isLarge: boolean; number: number }): string {
  if (number >= WIDE_NUMBER) {
    return isLarge ? "text-[0.875em]" : "text-[0.75em]";
  }

  return isLarge ? "text-[1em]" : "text-[0.875em]";
}

/** A stage's mark on every drawing of the plan, drawn in `em`. */
export function StageDisc({
  arrives = false,
  className,
  look,
  number,
}: {
  arrives?: boolean;
  className?: string;
  look: keyof typeof DISC;
  number: number;
}) {
  const isLarge = look === "now" || look === "seen";

  return (
    <span
      className={cn(
        "col-start-1 row-start-1 grid place-items-center rounded-full font-semibold tabular-nums forced-colors:border",
        DISC[look],
        arrives && "animate-settle",
        className,
      )}
      // No hop comes before a landed one, so its check waits for nothing.
      style={arrives && look !== "landed" ? LANDS : undefined}
    >
      {look === "done" || look === "landed" ? (
        <CheckIcon
          aria-hidden="true"
          className={look === "landed" ? "size-[1.375em]" : "size-[1.125em]"}
        />
      ) : (
        <span className={getNumberSize({ isLarge, number })}>{number}</span>
      )}
    </span>
  );
}

const CLOSER_HALO = { call: "bg-kind-conversation/25", trickster: "bg-trickster/25" } as const;

/** What closes a group of stages: the Trickster's face or a call, on the line. */
export function RoadCloserMark({
  arrives = false,
  closer: { kind, state },
}: {
  arrives?: boolean;
  closer: Pick<NonNullable<RoadStage["closer"]>, "kind" | "state">;
}) {
  const isLit = state === "now";
  const mark = cn(state === "done" && "opacity-40 contrast-more:opacity-60");

  return (
    <>
      {isLit && (
        <span
          className={cn(
            "absolute inset-[-0.375em] rounded-full",
            CLOSER_HALO[kind],
            arrives && "animate-settle",
          )}
          style={arrives ? LANDS : undefined}
        />
      )}
      <span
        className={cn(
          "bg-background relative col-start-1 row-start-1 grid place-items-center rounded-full",
          isLit ? "size-[3em]" : "size-[2.5em]",
        )}
      >
        {kind === "trickster" ? (
          <TricksterFace className={cn(isLit ? "size-[2.75em]" : "size-[2.25em]", mark)} />
        ) : (
          <KindIcon
            className={cn(isLit ? "size-[1.5em]" : "size-[1.25em]", mark)}
            kind="conversation"
          />
        )}
      </span>
    </>
  );
}

function getLook({
  isLanded,
  isSeen,
  stage,
}: {
  isLanded: boolean;
  isSeen: boolean;
  stage: RoadStage;
}): keyof typeof DISC {
  if (isLanded) {
    return "landed";
  }

  return isSeen && stage.state !== "now" ? "seen" : stage.state;
}

export function PlaceMark({
  arrives,
  isLanded,
  isSeen,
  place,
}: {
  arrives: boolean;
  /** Just finished ahead of the learner's own: its check is what the road is about. */
  isLanded: boolean;
  isSeen: boolean;
  place: RoadPlace;
}) {
  if (place.kind === "closer") {
    return <RoadCloserMark arrives={arrives} closer={place.closer} />;
  }

  const { number } = place.stage;
  const look = getLook({ isLanded, isSeen, stage: place.stage });

  return arrives && (look === "landed" || look === "now") ? (
    <>
      <StageDisc look="ahead" number={number} />
      <StageDisc arrives look={look} number={number} />
    </>
  ) : (
    <StageDisc look={look} number={number} />
  );
}

export function usePlaceName() {
  const t = useExtracted();

  return ({ closer, kind, stage: { number, state, title } }: RoadPlace): string => {
    if (kind === "closer") {
      return closer.kind === "trickster"
        ? t({
            description:
              "Read aloud for the Trickster's face on the line of a plan's numbered stages: the fight that comes after that stage.",
            message: "The Trickster, after Stage {number, number}",
            values: { number },
          })
        : t({
            description:
              "Read aloud for a call's mark on the line of a plan's numbered stages: the spoken conversation that comes after that stage.",
            message: "Call, after Stage {number, number}",
            values: { number },
          });
    }

    if (state === "done") {
      return t({
        description: "Read aloud for a finished stage on the line of a plan's numbered stages.",
        message: "Stage {number, number}, {title}, done",
        values: { number, title },
      });
    }

    if (state === "now") {
      return t({
        description:
          "Read aloud for the stage the learner is in, on the line of a plan's numbered stages.",
        message: "Stage {number, number}, {title}, you are here",
        values: { number, title },
      });
    }

    return t({
      description: "Read aloud for a stage still ahead on the line of a plan's numbered stages.",
      message: "Stage {number, number}, {title}",
      values: { number, title },
    });
  };
}
