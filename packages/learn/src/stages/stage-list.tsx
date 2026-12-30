"use client";

import { OpenPageHere } from "@zoonk/ui/components/open-page-here";
import { SharedTricksterFaces } from "@zoonk/ui/components/shared-trickster-face";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LineDrawings } from "../_components/lesson-icon";
import { LessonPicture } from "../_components/lesson-picture";
import {
  LIST_ROW_CLASS,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { DoneMark } from "../_components/status-mark";
import { useStopTitle } from "../_components/stop-copy";
import { CloserMark, Line, StageMark } from "./stage-marks";
import { usePathStageName, usePathStagesName } from "./stage-name";
import { type StagePlace, type StageRow } from "./stage-rows";

/** Where a row opens; null for a list that only shows a plan. */
export type StageHref = (place: StagePlace) => string | null;

const ROW_CLASS = "min-h-14 items-center gap-4";

/** The learner's own row, on a tint under the line and the mark. */
const HERE_CLASS =
  "before:bg-success/10 hover:before:bg-success/15 active:before:bg-success/20 before:forced-bar";

/** The marks' column: as wide as a stage's disc, which the line runs down the middle of. */
const MARK_CLASS =
  "relative grid w-9 shrink-0 place-items-center content-center justify-center self-stretch";

function useStateWords() {
  const t = useExtracted();

  return ({ isDone, isHere }: { isDone: boolean; isHere: boolean }): string => {
    if (isHere) {
      return t(", you are here");
    }

    return isDone ? t(", done") : "";
  };
}

function RowTitle({
  children,
  isDone,
  isHere,
}: {
  children: React.ReactNode;
  isDone: boolean;
  isHere: boolean;
}) {
  const stateWords = useStateWords()({ isDone, isHere });

  return (
    <ListRowTitle
      className={cn(
        "wrap-anywhere",
        isHere && "translate-y-[0.5px] text-base leading-snug font-semibold",
      )}
    >
      {children}
      {stateWords && <span className="sr-only">{stateWords}</span>}
    </ListRowTitle>
  );
}

const PICTURE_SIZE = 32;

function StageContent({
  isHere,
  showSubject,
  stage,
}: {
  isHere: boolean;
  showSubject: boolean;
  stage: StageRow;
}) {
  const t = useExtracted();
  const stageName = usePathStageName();
  const stagesName = usePathStagesName();
  const isDone = stage.state === "done";
  const isRun = stage.lastNumber > stage.number;

  const name = isRun
    ? stagesName({ first: stage.number, last: stage.lastNumber })
    : stageName(stage.number);

  return (
    <>
      <ListRowContent>
        <RowTitle isDone={isDone} isHere={isHere}>
          <span className="sr-only">{`${name}, `}</span>
          {stage.title}
        </RowTitle>
        {showSubject && stage.subject && <ListRowDescription>{stage.subject}</ListRowDescription>}
      </ListRowContent>

      {isHere && (
        <ListRowTrailing>
          {t("{done, number} of {total, number}", {
            done: stage.lessonsDone,
            total: stage.lessonsTotal,
          })}
        </ListRowTrailing>
      )}

      {stage.picture && (
        <LessonPicture
          className="size-8"
          drawn={!isDone && !isHere}
          picture={stage.picture}
          size={PICTURE_SIZE}
        />
      )}
    </>
  );
}

function CloserContent({
  closer,
  isHere,
}: {
  closer: NonNullable<StageRow["closer"]>;
  isHere: boolean;
}) {
  const stopTitle = useStopTitle();
  const isDone = closer.state === "done";

  return (
    <>
      <ListRowContent>
        <RowTitle isDone={isDone} isHere={isHere}>
          {stopTitle({ kind: closer.kind, number: null, title: null })}
        </RowTitle>
      </ListRowContent>
      {isDone && (
        <span className="grid w-8 shrink-0 place-items-center">
          <DoneMark />
        </span>
      )}
    </>
  );
}

function PlaceRow({
  hrefFor,
  isFirst,
  place,
  showSubject,
}: {
  hrefFor: StageHref;
  isFirst: boolean;
  place: StagePlace;
  showSubject: boolean;
}) {
  const { isHere, isReached, stage } = place;
  const href = hrefFor(place);
  const behind = isReached ? "behind" : "ahead";

  const content = (
    <>
      <span className={MARK_CLASS}>
        <Line isFirst={isFirst} look={isHere ? "here" : behind} />
        <span aria-hidden="true" className="contents">
          {place.kind === "stage" ? (
            <StageMark isHere={isHere} stage={stage} />
          ) : (
            <CloserMark closer={place.closer} isHere={isHere} />
          )}
        </span>
      </span>

      {place.kind === "stage" ? (
        <StageContent isHere={isHere} showSubject={showSubject} stage={stage} />
      ) : (
        <CloserContent closer={place.closer} isHere={isHere} />
      )}
    </>
  );

  return href ? (
    <ListRowLink className={cn(ROW_CLASS, isHere && HERE_CLASS)} end={false} href={href}>
      {content}
    </ListRowLink>
  ) : (
    <div className={cn(LIST_ROW_CLASS, ROW_CLASS, isHere && HERE_CLASS)}>{content}</div>
  );
}

/** One step of the line. The page opens at one with a few rows over it in sight under the page's bar. */
function Step({ className, ...props }: React.ComponentProps<"li">) {
  return <li className={cn("relative scroll-mt-(--stages-open)", className)} {...props} />;
}

/**
 * Decisions and news about the plan, on the line where the learner is, or after its end (a null
 * `look`). It takes no room while there's nothing to say, and the page opens at it either way.
 */
export function StageListNote({
  children,
  className,
  look,
  ...props
}: React.ComponentProps<"li"> & { look: React.ComponentProps<typeof Line>["look"] | null }) {
  return (
    <Step
      className={cn(
        // In the list's flow even when it's empty: the page opens at it.
        "not-has-[[data-slot=stage-note]>:not(:empty)]:h-0 not-has-[[data-slot=stage-note]>:not(:empty)]:overflow-hidden",
        className,
      )}
      {...props}
    >
      <div className="flex gap-4">
        <span className={MARK_CLASS}>{look && <Line look={look} />}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-4 py-3" data-slot="stage-note">
          {children}
        </div>
      </div>
      <OpenPageHere />
    </Step>
  );
}

/** The goal's flag, where the line ends. */
export function StageListEnd({
  children,
  isReached,
  onPress,
}: {
  children: React.ReactNode;
  isReached: boolean;
  /** Opens a dialog. */
  onPress?: () => void;
}) {
  const content = (
    <>
      <span className={MARK_CLASS}>
        <Line isLast look={isReached ? "behind" : "ahead"} />
        <span
          className="bg-background relative grid size-9 place-items-center"
          data-slot="list-row-leading"
        >
          <FlagIcon aria-hidden="true" className="size-5" />
        </span>
      </span>
      {children}
    </>
  );

  return (
    <Step data-state="finish">
      {onPress ? (
        <ListRowButton
          aria-haspopup="dialog"
          chevron={false}
          className={ROW_CLASS}
          onClick={onPress}
        >
          {content}
        </ListRowButton>
      ) : (
        <div className={cn(LIST_ROW_CLASS, ROW_CLASS)}>{content}</div>
      )}
    </Step>
  );
}

export function getPlaceKey({ kind, stage }: StagePlace): string {
  return `${kind}-${stage.id}`;
}

export function StageListPlace({
  hrefFor,
  isFirst,
  place,
  showSubject,
}: {
  hrefFor: StageHref;
  isFirst: boolean;
  place: StagePlace;
  showSubject: boolean;
}) {
  return (
    <Step aria-current={place.isHere ? "step" : undefined} data-state={place.stage.state}>
      <PlaceRow hrefFor={hrefFor} isFirst={isFirst} place={place} showSubject={showSubject} />
    </Step>
  );
}

export function StageList({ className, ...props }: React.ComponentProps<"ol">) {
  const t = useExtracted();

  return (
    <LineDrawings>
      <SharedTricksterFaces>
        <ol
          aria-label={t("Stages")}
          className={cn("flex flex-col [--stages-open:15rem]", className)}
          data-slot="stage-list"
          {...props}
        />
      </SharedTricksterFaces>
    </LineDrawings>
  );
}
