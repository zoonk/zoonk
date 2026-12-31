"use client";

import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, FastForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useAlreadyKnownWords } from "./already-known-words";
import { emSquare } from "./em-square";
import { KindIcon } from "./kind-tile";
import { type RoadPlace, type RoadStage } from "./road-places";

const HOP_LANDS_BEATS = 2.5;

/** When the buddy's hop lands: what changes under it, and the number it changes, wait for this. */
export const HOP_LANDS_MS = HOP_LANDS_BEATS * BEAT_MS;

const LANDS = { animationDelay: `${HOP_LANDS_MS}ms` };

export const DISC_SIZE = 2.25;
export const LARGE_DISC_SIZE = 2.75;
const CHECK_SIZE = 1.125;
const LARGE_CHECK_SIZE = 1.375;
const KNOWN_SIZE = 1;

/** How far the halo of the learner's place, or of what closes a group on its turn, reaches past it. */
const HALO = "0.375em";

const LARGE_DISC = {
  className: "bg-success text-background",
  size: LARGE_DISC_SIZE,
  style: { boxShadow: `0 0 0 ${HALO} color-mix(in oklab, var(--success) 25%, transparent)` },
};

const QUIET_DISC_CLASS =
  "bg-background ring-foreground/30 ring-1 ring-inset contrast-more:ring-foreground";

const SEEN_SHADOW = "0 0 0 2px var(--background), 0 0 0 4px var(--foreground)";

const DISC = {
  ahead: { className: cn(QUIET_DISC_CLASS, "text-foreground"), size: DISC_SIZE, style: {} },
  done: { className: "bg-success text-background", size: DISC_SIZE, style: {} },
  known: { className: cn(QUIET_DISC_CLASS, "text-muted-foreground"), size: DISC_SIZE, style: {} },
  landed: LARGE_DISC,
  now: LARGE_DISC,
  seen: {
    className: "bg-background text-foreground ring-foreground ring-2 ring-inset",
    size: LARGE_DISC_SIZE,
    style: {},
  },
  seenDone: {
    className: "bg-success text-background",
    size: DISC_SIZE,
    style: { boxShadow: SEEN_SHADOW },
  },
  seenKnown: {
    className: "bg-background text-muted-foreground",
    size: DISC_SIZE,
    style: { boxShadow: SEEN_SHADOW },
  },
} as const;

const CHECKED_LOOKS = new Set<keyof typeof DISC>(["done", "landed", "seenDone"]);

const KNOWN_LOOKS = new Set<keyof typeof DISC>(["known", "seenKnown"]);

/** From here a number is wider than its disc at the usual size. */
export const WIDE_NUMBER = 1000;

function getNumberSize({ isLarge, number }: { isLarge: boolean; number: number }): string {
  if (number >= WIDE_NUMBER) {
    return isLarge ? "0.875em" : "0.75em";
  }

  return isLarge ? "1em" : "0.875em";
}

function DiscSign({ look, number }: { look: keyof typeof DISC; number: number }) {
  if (CHECKED_LOOKS.has(look)) {
    return (
      <CheckIcon
        aria-hidden="true"
        style={emSquare(look === "landed" ? LARGE_CHECK_SIZE : CHECK_SIZE)}
      />
    );
  }

  if (KNOWN_LOOKS.has(look)) {
    return (
      <FastForwardIcon aria-hidden="true" className="fill-current" style={emSquare(KNOWN_SIZE)} />
    );
  }

  const isLarge = look === "now" || look === "seen";
  return <span style={{ fontSize: getNumberSize({ isLarge, number }) }}>{number}</span>;
}

/**
 * A stage's mark on every drawing of the plan, drawn in `em`: a check once it's studied, `StatusMark`'s
 * fast-forward when the learner already knew it.
 */
export function StageDisc({
  arrives = false,
  look,
  number,
  size,
}: {
  arrives?: boolean;
  look: keyof typeof DISC;
  number: number;
  /** One size for every look, in a list where each has the same room. */
  size?: number;
}) {
  const disc = DISC[look];

  return (
    <span
      className={cn(
        "col-start-1 row-start-1 grid place-items-center rounded-full font-semibold tabular-nums forced-colors:border",
        disc.className,
        arrives && "animate-settle",
      )}
      style={{
        ...emSquare(size ?? disc.size),
        ...disc.style,
        // No hop comes before a landed one, so its check waits for nothing.
        ...(arrives && look !== "landed" && LANDS),
      }}
    >
      <DiscSign look={look} number={number} />
    </span>
  );
}

const CLOSER_HALO = { call: "bg-kind-conversation", trickster: "bg-trickster" } as const;

const CLOSER_SIZE = {
  lit: { disc: 3, face: 2.75, icon: 1.5 },
  quiet: { disc: 2.5, face: 2.25, icon: 1.25 },
} as const;

/** What closes a group of stages: the Trickster's face or a call, on the line. */
export function RoadCloserMark({
  arrives = false,
  closer: { kind, state },
}: {
  arrives?: boolean;
  closer: Pick<NonNullable<RoadStage["closer"]>, "kind" | "state">;
}) {
  const isLit = state === "now";
  const size = CLOSER_SIZE[isLit ? "lit" : "quiet"];
  const mark = cn(state === "done" && "opacity-40 contrast-more:opacity-60");

  return (
    <>
      {isLit && (
        <span
          className={cn("absolute rounded-full", arrives && "animate-settle")}
          style={{ inset: `-${HALO}`, ...(arrives && LANDS) }}
        >
          <span className={cn("block size-full rounded-full opacity-25", CLOSER_HALO[kind])} />
        </span>
      )}
      <span
        className="bg-background relative col-start-1 row-start-1 grid place-items-center rounded-full"
        style={emSquare(size.disc)}
      >
        <span
          className="grid place-items-center *:size-full"
          style={emSquare(kind === "trickster" ? size.face : size.icon)}
        >
          {kind === "trickster" ? (
            <TricksterFace className={mark} />
          ) : (
            <KindIcon className={mark} kind="conversation" />
          )}
        </span>
      </span>
    </>
  );
}

const SEEN_LOOK = { ahead: "seen", done: "seenDone", known: "seenKnown", now: "now" } as const;

function getLook({
  isLanded,
  isSeen,
  stage: { known, state },
}: {
  isLanded: boolean;
  isSeen: boolean;
  stage: RoadStage;
}): keyof typeof DISC {
  if (isLanded) {
    return "landed";
  }

  const look = state === "done" && known ? "known" : state;
  return isSeen ? SEEN_LOOK[look] : look;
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
  const alreadyKnown = useAlreadyKnownWords();

  return ({ closer, kind, stage: { known, number, state, title } }: RoadPlace): string => {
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

    const name = t({
      description: "Read aloud for a stage still ahead on the line of a plan's numbered stages.",
      message: "Stage {number, number}, {title}",
      values: { number, title },
    });

    if (state === "done" && known) {
      return `${name}${alreadyKnown}`;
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

    return name;
  };
}
