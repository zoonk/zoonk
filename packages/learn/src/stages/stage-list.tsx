"use client";

import { SharedTricksterFaces } from "@zoonk/ui/components/shared-trickster-face";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useAlreadyKnownWords } from "../_components/already-known-words";
import { LineDrawings } from "../_components/lesson-icon";
import { LessonPicture } from "../_components/lesson-picture";
import {
  LIST_ROW_CLASS,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { DoneMark } from "../_components/status-mark";
import { useStopTitle } from "../_components/stop-copy";
import { FrequencyChip } from "../syllabus/frequency-chip";
import { CloserMark, Line, StageMark } from "./stage-marks";
import { usePathStageName, usePathStagesName } from "./stage-name";
import { type StagePlace, type StageRow } from "./stage-rows";

/** Where a row opens; null for a list that only shows a plan. */
export type StageHref = (place: StagePlace) => string | null;

export const ROW_CLASS = "min-h-14 items-center gap-4";

/** The learner's own row, on a tint under the line and the mark. */
const HERE_CLASS =
  "before:bg-success/10 hover:before:bg-success/15 active:before:bg-success/20 before:forced-bar";

/** The marks' column: as wide as a stage's disc, which the line runs down the middle of. */
export const MARK_CLASS =
  "relative grid w-9 shrink-0 place-items-center content-center justify-center self-stretch";

type RowState = { isDone: boolean; isHere: boolean; isKnown?: boolean };

function useStateWords() {
  const t = useExtracted();
  const alreadyKnown = useAlreadyKnownWords();

  return ({ isDone, isHere, isKnown }: RowState): string => {
    if (isHere) {
      return t(", you are here");
    }

    if (isKnown) {
      return alreadyKnown;
    }

    return isDone ? t(", done") : "";
  };
}

function RowTitle({ children, ...state }: RowState & { children: React.ReactNode }) {
  const { isHere } = state;
  const stateWords = useStateWords()(state);

  return (
    <ListRowTitle
      className={cn(
        "wrap-break-word",
        isHere && "translate-y-[0.5px] text-base leading-snug font-semibold",
      )}
    >
      {children}
      {stateWords && <span className="sr-only">{stateWords}</span>}
    </ListRowTitle>
  );
}

const PICTURE_SIZE = 32;

/** Text set very large takes the picture's room. */
const PICTURE_CLASS = "size-8 @max-[14rem]/stages:hidden";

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
  const isAskedAhead = stage.askedOften === true && !isDone && !isHere;

  const name = isRun
    ? stagesName({ first: stage.number, last: stage.lastNumber })
    : stageName(stage.number);

  return (
    <>
      <ListRowBody>
        <ListRowContent>
          <RowTitle isDone={isDone} isHere={isHere} isKnown={stage.known}>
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
        {isAskedAhead && (
          <ListRowTrailing>
            <FrequencyChip frequency="high" />
          </ListRowTrailing>
        )}
      </ListRowBody>

      {stage.picture ? (
        <LessonPicture
          className={PICTURE_CLASS}
          drawn={!isHere && (!isDone || stage.known === true)}
          picture={stage.picture}
          size={PICTURE_SIZE}
        />
      ) : (
        // A stage far ahead has no picture yet: what its row ends on still lines up with the others.
        (isHere || isAskedAhead) && (
          <span aria-hidden="true" className={cn("shrink-0", PICTURE_CLASS)} />
        )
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
export function Step({ className, ...props }: React.ComponentProps<"li">) {
  return <li className={cn("relative scroll-mt-60", className)} {...props} />;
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
          className={cn("@container/stages flex flex-col", className)}
          data-slot="stage-list"
          {...props}
        />
      </SharedTricksterFaces>
    </LineDrawings>
  );
}
