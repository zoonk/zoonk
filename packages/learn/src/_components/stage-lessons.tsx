"use client";

import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { BusyIcon } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useAlreadyKnownWords } from "./already-known-words";
import { coverSize, coverSquare } from "./cover-size";
import { KindIcon, type LearnKind } from "./kind-tile";
import { LessonPicture } from "./lesson-picture";
import { ListRow, ListRowContent, ListRowLink, ListRowTitle, ListRowTrailing } from "./list-group";
import { DoneMark, StatusMark } from "./status-mark";
import { StepStartRow } from "./step-open-failed";
import { type StopOpen } from "./stop-row";

/** In rem, the least a card takes beside the cover, and under it, where four still make one row. */
const CARD_BESIDE = 10.5;
const CARD_UNDER = 7.25;
const CARD_GAP = 1;

/** A stage's lessons: rows on a phone, and where their shelf has room (`CoverShelf`) a card each. */
export function StageLessons({
  className,
  count,
  ...props
}: React.ComponentProps<"ul"> & {
  /** Every card has to fit beside the cover for one to stand there. */
  count: number;
}) {
  return (
    <ul
      className={cn("flex min-w-0 flex-col @min-[32rem]/cover:grid", className)}
      data-slot="stage-lessons"
      style={{
        flex: `${count} 1 ${count * (CARD_BESIDE + CARD_GAP) - CARD_GAP}rem`,
        gap: coverSize({ phone: 0, wide: CARD_GAP }),
        gridTemplateColumns: `repeat(auto-fit, minmax(${CARD_UNDER}rem, 1fr))`,
      }}
      {...props}
    />
  );
}

const PICTURE_SIZE = 96;
/** By the screen, which is the closest a picture can tell its shelf's room by. */
const PICTURE_SIZES = "(width >= 35rem) 6rem, 2rem";

const ITEM_CLASS =
  "flex flex-col @min-[32rem]/cover:bg-muted/70 @min-[32rem]/cover:rounded-xl @min-[32rem]/cover:text-center";

/** The card is the row's fill at rest, so what a press or the keyboard draws covers it whole. */
const ROW_CLASS =
  "min-h-12 flex-1 items-center @min-[32rem]/cover:flex-col @min-[32rem]/cover:text-center @min-[32rem]/cover:before:inset-0 @min-[32rem]/cover:before:rounded-xl";

/** A name starts right under its picture, on one line with the other cards'. */
const CARD_WORDS = {
  marginBottom: coverSize({ phone: 0, wide: 1 }),
  marginInline: coverSize({ phone: 0, wide: 0.75 }),
};

/** What a press couldn't do, under the name on a phone and across the card. */
const ERROR_ROOM = {
  paddingInline: `${coverSize({ phone: 2.75, wide: 0.75 })} ${coverSize({ phone: 0, wide: 0.75 })}`,
};

function PictureRoom({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="grid shrink-0 place-items-center"
      style={{ ...coverSquare({ phone: 2, wide: 6 }), marginTop: coverSize({ phone: 0, wide: 2 }) }}
    >
      {children}
    </span>
  );
}

/** What isn't a lesson, such as a set to play, goes by its own mark in the picture's room. */
function RowPicture({
  done,
  kind,
  picture,
}: {
  done: boolean;
  kind: LearnKind;
  picture: LessonIcon | null;
}) {
  return (
    <PictureRoom>
      {kind === "lesson" && (
        <LessonPicture
          className="size-full"
          drawn={!done}
          picture={picture}
          size={PICTURE_SIZE}
          sizes={PICTURE_SIZES}
        />
      )}
      {kind === "challenge" && <TricksterFace className="size-full p-0.5" />}
      {kind !== "lesson" && kind !== "challenge" && <KindIcon className="size-1/2" kind={kind} />}
    </PictureRoom>
  );
}

/** At a row's end, and in a card's corner: what's there gives way to a spinner while a press waits. */
function RowEnd({ children }: { children?: React.ReactNode }) {
  return (
    <span
      className="flex shrink-0 items-center @min-[32rem]/cover:absolute"
      style={{ insetInlineEnd: "0.875rem", top: "0.875rem" }}
    >
      <BusyIcon className="min-h-4 min-w-4 items-center">{children}</BusyIcon>
    </span>
  );
}

function LessonRow({
  children,
  end,
  open,
}: {
  children: React.ReactNode;
  end: React.ReactNode;
  open?: StopOpen;
}) {
  if (!open) {
    return (
      <ListRow className={ROW_CLASS}>
        {children}
        {end && <RowEnd>{end}</RowEnd>}
      </ListRow>
    );
  }

  return "href" in open ? (
    <ListRowLink
      className={ROW_CLASS}
      end={<RowEnd>{end}</RowEnd>}
      href={open.href}
      lessonWritten={open.lessonWritten}
    >
      {children}
    </ListRowLink>
  ) : (
    <StepStartRow chevron={false} className={ROW_CLASS} errorStyle={ERROR_ROOM} start={open.start}>
      {children}
      <RowEnd>{end}</RowEnd>
    </StepStartRow>
  );
}

function OverMark({ known }: { known: boolean }) {
  const t = useExtracted();
  const alreadyKnown = useAlreadyKnownWords();

  return (
    <>
      {known ? <StatusMark status="skipped" /> : <DoneMark />}
      <span className="sr-only">{known ? alreadyKnown : t("Done")}</span>
    </>
  );
}

/**
 * One lesson of a stage: waiting as a line drawing, learned in color with a check. One the learner
 * already knew stays a drawing, passed over.
 */
export function StageLesson({
  detail,
  done = false,
  kind = "lesson",
  known = false,
  open,
  picture,
  title,
}: {
  /** At the row's end, such as the stage a fight left to win follows. */
  detail?: string;
  done?: boolean;
  kind?: LearnKind;
  /** Done without being studied. */
  known?: boolean;
  /** Left out, the row can't be pressed. */
  open?: StopOpen;
  picture: LessonIcon | null;
  title: string;
}) {
  const end = done ? (
    <OverMark known={known} />
  ) : (
    detail && <ListRowTrailing>{detail}</ListRowTrailing>
  );

  return (
    <li className={ITEM_CLASS}>
      <LessonRow end={end} open={open}>
        <RowPicture done={done && !known} kind={kind} picture={picture} />
        <ListRowContent className="min-h-0 justify-start" style={CARD_WORDS}>
          <ListRowTitle
            className={cn("long-words wrap-anywhere", done && "text-muted-foreground font-normal")}
          >
            {title}
          </ListRowTitle>
        </ListRowContent>
      </LessonRow>
    </li>
  );
}

export function StageLessonSkeleton() {
  return (
    <li className={ITEM_CLASS}>
      <ListRow className={ROW_CLASS}>
        <PictureRoom>
          <Skeleton as="span" className="size-full" />
        </PictureRoom>
        <ListRowContent className="min-h-0 justify-start" style={CARD_WORDS}>
          <Skeleton as="span" className="h-3 w-32 max-w-full rounded-sm" />
        </ListRowContent>
      </ListRow>
    </li>
  );
}
