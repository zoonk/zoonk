"use client";

import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useFormatShare } from "../_utils/percent";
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

const PICTURE_SIZE = 128;
const PICTURE_CLASS = "max-h-[82%]";
/** Text set very large leaves the picture a strip (`CoverArt`). */
const MARK_CLASS = "size-14 max-h-[60%] @max-[17rem]/cover:size-10";
const PERCENT = 100;

function CoverMark({ isLarge, subject }: { isLarge: boolean; subject: CoverSubject }) {
  const pictureClass = cn(
    PICTURE_CLASS,
    isLarge ? "size-32" : "size-28 @max-[17rem]/cover:size-13",
  );

  if (subject.kind === "lesson") {
    return (
      <LessonPicture
        className={cn(pictureClass, !subject.held && "*:text-success")}
        drawn={subject.held}
        picture={subject.picture}
        size={PICTURE_SIZE}
      />
    );
  }

  if (subject.kind === "goalEnd") {
    return <FlagIcon aria-hidden="true" className={cn("text-success", MARK_CLASS)} />;
  }

  return subject.kind === "challenge" ? (
    <TricksterFace className={pictureClass} />
  ) : (
    <KindIcon className={MARK_CLASS} kind={subject.kind} />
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

/** By the cover's own width: half of it for the words, until they're as wide as they read well. */
const COVER_SIZES: CSSPropertiesWithVariables = {
  "--cover-art": "clamp(13rem, 22cqw, 20rem)",
  "--cover-words": "min(50cqw - 0.875rem, clamp(24rem, 27cqw, 32rem))",
};

/**
 * What's next: its picture, its name, a line about it and its one action. On a phone the picture runs
 * past the page's gutter to both edges of the screen and its words keep the page's edge; where
 * there's room the words sit beside it, at the width they read well in, and the picture takes the rest.
 */
export function Cover({ children, className, ...props }: React.ComponentProps<"section">) {
  return (
    <section className={cn("@container/cover w-full", className)} data-slot="cover" {...props}>
      <div
        className="grid @min-[32rem]/cover:grid-cols-[minmax(0,1fr)_var(--cover-words)] @min-[32rem]/cover:gap-x-7"
        style={COVER_SIZES}
      >
        {children}
      </div>
    </section>
  );
}

/** Edge to edge on a phone, then as tall as the words beside it need. */
export const COVER_ART_CLASS =
  "-mx-(--page-gutter,0px) h-[clamp(6.5rem,18dvh,9.5rem)] @max-[17rem]/cover:h-16 @min-[32rem]/cover:mx-0 @min-[32rem]/cover:h-auto @min-[32rem]/cover:min-h-(--cover-art) @min-[32rem]/cover:rounded-xl";

export function CoverArt({ className, ...props }: React.ComponentProps<typeof CoverPicture>) {
  return <CoverPicture className={cn(COVER_ART_CLASS, className)} {...props} />;
}

export function CoverBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex min-w-0 flex-col pt-4 @min-[32rem]/cover:py-1.5", className)}
      data-slot="cover-body"
      {...props}
    />
  );
}

export function CoverTitle({ children, className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      className={cn(
        "text-lg leading-snug font-semibold tracking-tight wrap-anywhere hyphens-auto [hyphenate-limit-chars:12] @min-[32rem]/cover:text-xl @min-[32rem]/cover:leading-tight",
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
 * Room for two lines always, so the action under it holds its place from one cover to the next. Text
 * set very large puts it under the action instead, which keeps that on the first screen.
 */
export function CoverLine({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "text-muted-foreground mt-1 min-h-[2lh] text-sm leading-relaxed text-pretty @max-[17rem]/cover:order-last @max-[17rem]/cover:mt-4 @max-[17rem]/cover:min-h-0 @min-[32rem]/cover:mt-2 @min-[32rem]/cover:text-base",
        className,
      )}
      data-slot="cover-line"
      {...props}
    />
  );
}

/** The main action, alone or last beside another; two that don't fit on one line take one each. */
export function CoverActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "mt-3.5 flex flex-wrap gap-2 *:min-w-max *:flex-1 *:basis-24 @min-[32rem]/cover:mt-auto @min-[32rem]/cover:pt-3.5",
        className,
      )}
      data-slot="cover-actions"
      {...props}
    />
  );
}
