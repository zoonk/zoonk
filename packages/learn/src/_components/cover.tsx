"use client";

import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useFormatShare } from "../_utils/percent";
import { COVER_ROOM, coverSize, coverSquare } from "./cover-size";
import { KindIcon, type LearnKind } from "./kind-tile";
import { LessonPicture } from "./lesson-picture";

/** What a cover is about: a lesson by its own picture, anything else by its mark. */
export type CoverSubject =
  | { kind: Exclude<LearnKind, "lesson"> | "goalEnd" }
  | {
      /** A lesson that can't start yet, which keeps its place without its color. */
      held?: boolean;
      kind: "lesson";
      picture: LessonIcon | null;
    };

/** Each mark's own hue as a wash behind it. */
const TINT_CLASS = {
  challenge: "bg-trickster/15",
  conversation: "bg-kind-conversation/15",
  essay: "bg-kind-conversation/15",
  goalEnd: "bg-success/15",
  lesson: "bg-success/15",
  mindMap: "bg-kind-mind-map/15",
  mistakes: "bg-kind-review/15",
  mock: "bg-kind-mock/15",
  practice: "bg-kind-review/15",
  review: "bg-kind-review/15",
  test: "bg-kind-mock/15",
} as const satisfies Readonly<Record<CoverSubject["kind"], string>>;

function getTint(subject: CoverSubject): string {
  return subject.kind === "lesson" && subject.held ? "bg-surface-3/60" : TINT_CLASS[subject.kind];
}

const PICTURE_SIZE = 160;
const PICTURE = { phone: 7, wide: 10 };
const LARGE_PICTURE = { phone: 8, wide: 8 };
const MARK = { phone: 3.5, wide: 5.5 };
const LARGE_MARK = { phone: 3.5, wide: 3.5 };
/** A lesson's picture is a sticker, put down by hand. */
const STICKER_TILT = "6deg";
const PERCENT = 100;

/** A picture or a face, which a low panel shrinks (`CoverArt`). */
function CoverObject({
  children,
  isLarge,
  tilt,
}: {
  children: React.ReactNode;
  isLarge: boolean;
  tilt?: string;
}) {
  return (
    <span
      className="block max-h-[82%] *:size-full"
      style={{ ...coverSquare(isLarge ? LARGE_PICTURE : PICTURE), rotate: tilt }}
    >
      {children}
    </span>
  );
}

function CoverMark({ isLarge, subject }: { isLarge: boolean; subject: CoverSubject }) {
  if (subject.kind === "challenge") {
    return (
      <CoverObject isLarge={isLarge}>
        <TricksterFace />
      </CoverObject>
    );
  }

  if (subject.kind === "lesson" && subject.picture) {
    return (
      <CoverObject isLarge={isLarge} tilt={isLarge ? undefined : STICKER_TILT}>
        <LessonPicture drawn={subject.held} picture={subject.picture} size={PICTURE_SIZE} />
      </CoverObject>
    );
  }

  return (
    <span
      className={cn(
        "block max-h-[60%] *:size-full",
        (subject.kind === "goalEnd" || (subject.kind === "lesson" && !subject.held)) &&
          "*:text-success",
      )}
      style={coverSquare(isLarge ? LARGE_MARK : MARK)}
    >
      {subject.kind === "goalEnd" ? (
        <FlagIcon aria-hidden="true" />
      ) : (
        <KindIcon kind={subject.kind} />
      )}
    </span>
  );
}

export function CoverPicture({
  children,
  className,
  isLarge = false,
  subject,
  ...props
}: Omit<React.ComponentProps<"span">, "role"> & {
  /** Its picture a size up, where it's a screen's one object. */
  isLarge?: boolean;
  subject: CoverSubject;
}) {
  return (
    <span
      className={cn(
        "relative grid place-items-center overflow-hidden",
        getTint(subject),
        className,
      )}
      data-kind={subject.kind}
      data-slot="cover-picture"
      {...props}
    >
      <CoverMark isLarge={isLarge} subject={subject} />
      {children}
    </span>
  );
}

export function CoverProgress({ share }: { share: number }) {
  const t = useExtracted();
  const formatShare = useFormatShare();

  return (
    <span
      aria-label={t({
        description:
          "Read aloud for a thin bar: how much of a lesson the learner has already done.",
        message: "Lesson progress",
      })}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(share * PERCENT)}
      aria-valuetext={formatShare(share)}
      className="bg-foreground/12 absolute inset-x-0 bottom-0 h-1 forced-color-adjust-none"
      data-slot="cover-progress"
      role="progressbar"
    >
      <span className="bg-success block h-full" style={{ width: `${share * PERCENT}%` }} />
    </span>
  );
}

/**
 * What's next with the rest of its stage (`StageLessons`). On a phone the lessons are rows under the
 * cover; where there's room each is a card, beside the cover when they all fit there and in a row
 * under it when they don't.
 */
export function CoverShelf({ children, className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn("@container/cover w-full", className)} data-slot="cover-shelf" {...props}>
      <div className="flex flex-wrap gap-4" style={COVER_ROOM}>
        {children}
      </div>
    </div>
  );
}

/**
 * What's next: its picture, its name, a line about it and its one action. On a phone the picture runs
 * past the page's gutter to both edges of the screen, with the words under it on the page's own edge.
 * Where there's room it's one card, the picture at its end. The words stand on the card's lower edge,
 * so the action keeps its place whatever the name's length.
 */
export function Cover({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      className={cn("relative flex min-w-0 flex-col", className)}
      data-slot="cover"
      style={{ flex: "2 1 30rem", minHeight: "14rem" }}
      {...props}
    />
  );
}

/** Edge to edge on a phone, then the whole card, under the words. */
export const COVER_ART_CLASS =
  "-mx-(--page-gutter,0px) h-[clamp(6.5rem,18dvh,9.5rem)] @max-[17rem]/cover:h-16 @min-[32rem]/cover:absolute @min-[32rem]/cover:inset-0 @min-[32rem]/cover:mx-0 @min-[32rem]/cover:h-auto @min-[32rem]/cover:rounded-xl";

/** The picture's part of the card's width, in rem. */
const ART_WIDTH = 13;

export function CoverArt({ className, ...props }: React.ComponentProps<typeof CoverPicture>) {
  return (
    <CoverPicture
      className={cn(COVER_ART_CLASS, className)}
      style={{
        // All but the picture's part, or nothing on a phone.
        paddingInlineStart: `clamp(0px, var(--cover-room, 0rem) * 999, 100% - ${ART_WIDTH}rem)`,
      }}
      {...props}
    />
  );
}

export function CoverBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("relative mt-auto flex min-w-0 flex-col", className)}
      data-slot="cover-body"
      style={{
        paddingBlock: `${coverSize({ phone: 1, wide: 2 })} ${coverSize({ phone: 0, wide: 2 })}`,
        paddingInline: `${coverSize({ phone: 0, wide: 2 })} ${coverSize({ phone: 0, wide: ART_WIDTH })}`,
      }}
      {...props}
    />
  );
}

export function CoverTitle({ children, className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      className={cn(
        "long-words text-lg leading-snug font-semibold tracking-tight text-balance wrap-anywhere @min-[32rem]/cover:text-2xl @min-[32rem]/cover:leading-tight",
        className,
      )}
      data-slot="cover-title"
      {...props}
    >
      {children}
    </h2>
  );
}

/**
 * Room for two lines always on a phone, so the action under it holds its place from one cover to the
 * next. Text set very large puts it under the action instead, which keeps that on the first screen.
 */
export function CoverLine({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "text-muted-foreground mt-1 min-h-[2lh] max-w-prose text-sm leading-relaxed text-pretty @max-[17rem]/cover:order-last @max-[17rem]/cover:mt-4 @max-[17rem]/cover:min-h-0 @min-[32rem]/cover:mt-2 @min-[32rem]/cover:min-h-0 @min-[32rem]/cover:text-base @min-[32rem]/cover:leading-snug",
        className,
      )}
      data-slot="cover-line"
      {...props}
    />
  );
}

/**
 * The main action, alone or last beside another; two that don't fit on one line take one each. They
 * share the width of a phone, and where there's room they start at the words' edge.
 */
export function CoverActions({ className, ...props }: React.ComponentProps<"div">) {
  const style: CSSPropertiesWithVariables = {
    // From nothing, each is as wide as its label before they share what's left.
    "--cover-action": coverSize({ phone: 6, wide: 0 }),
    marginTop: coverSize({ phone: 0.875, wide: 1.25 }),
    minWidth: coverSize({ phone: 0, wide: 12 }),
  };

  return (
    <div
      className={cn(
        "flex flex-wrap gap-2 *:min-w-fit *:flex-1 *:basis-(--cover-action) @min-[32rem]/cover:self-start",
        className,
      )}
      data-slot="cover-actions"
      style={style}
      {...props}
    />
  );
}
