"use client";

import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { BusyIcon } from "@zoonk/ui/components/button";
import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { KindIcon, type LearnKind } from "./kind-tile";
import { LessonPicture } from "./lesson-picture";
import { ListRow, ListRowContent, ListRowLink, ListRowTitle, ListRowTrailing } from "./list-group";
import { DoneMark } from "./status-mark";
import { StepStartRow } from "./step-open-failed";
import { type StopOpen } from "./stop-row";

export function StageLessons({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul className={cn("flex flex-col", className)} data-slot="stage-lessons" {...props} />;
}

const PICTURE_SIZE = 32;

const ROW_CLASS = "min-h-12 items-center";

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
  if (kind === "lesson") {
    return <LessonPicture className="size-8" drawn={!done} picture={picture} size={PICTURE_SIZE} />;
  }

  return (
    <span className="grid size-8 shrink-0 place-items-center">
      {kind === "challenge" ? (
        <TricksterFace className="size-7" />
      ) : (
        <KindIcon className="size-5" kind={kind} />
      )}
    </span>
  );
}

/** Nothing until the press is on its way, so the row ends as quietly as the others. */
const BUSY_END = (
  <BusyIcon className="size-4 shrink-0">
    <span />
  </BusyIcon>
);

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
        {end}
      </ListRow>
    );
  }

  return "href" in open ? (
    <ListRowLink
      className={ROW_CLASS}
      end={end || BUSY_END}
      href={open.href}
      lessonWritten={open.lessonWritten}
    >
      {children}
    </ListRowLink>
  ) : (
    <StepStartRow chevron={false} className={ROW_CLASS} errorClassName="pl-11" start={open.start}>
      {children}
      {end || BUSY_END}
    </StepStartRow>
  );
}

/** One lesson of a stage: waiting as a line drawing, learned in color with a check. */
export function StageLesson({
  detail,
  done = false,
  kind = "lesson",
  open,
  picture,
  title,
}: {
  /** At the row's end, such as the stage a fight left to win follows. */
  detail?: string;
  done?: boolean;
  kind?: LearnKind;
  /** Left out, the row can't be pressed. */
  open?: StopOpen;
  picture: LessonIcon | null;
  title: string;
}) {
  const t = useExtracted();

  const end = done ? (
    <>
      <DoneMark />
      <span className="sr-only">{t("Done")}</span>
    </>
  ) : (
    detail && <ListRowTrailing>{detail}</ListRowTrailing>
  );

  return (
    <li>
      <LessonRow end={end} open={open}>
        <RowPicture done={done} kind={kind} picture={picture} />
        <ListRowContent>
          <ListRowTitle className={cn(done && "text-muted-foreground font-normal")}>
            {title}
          </ListRowTitle>
        </ListRowContent>
      </LessonRow>
    </li>
  );
}
