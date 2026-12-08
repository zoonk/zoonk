"use client";

import { useExtracted } from "next-intl";
import { type LessonLimit, useLessonLimitWords } from "../_components/help-limit-notice";
import { KindIcon } from "../_components/kind-tile";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { StageKicker, StageTitle } from "../_components/stage";
import { StatusRegion } from "../_components/status-region";
import { useFormatDuration } from "../_utils/time-format";
import { getBlockKind } from "./block-kind";
import { type useNextStopStart } from "./next-stop-bar";
import { ReviewIntro } from "./review-intro";
import { type DayStep } from "./session-types";
import { useBlockTitle } from "./use-block-copy";
import { useKindName } from "./use-kind-name";

type StartAction = Pick<ReturnType<typeof useNextStopStart>, "busy" | "run" | "stopping">;

/** What stays free while a cap holds the next lesson: the step the wait would offer, as a row that opens it. */
function FreeStep({ start, step }: { start: StartAction; step: DayStep }) {
  const title = useBlockTitle();
  const formatDuration = useFormatDuration();

  return (
    <ListGroup>
      <ListRowButton
        aria-busy={start.busy || undefined}
        disabled={start.stopping || start.busy}
        onClick={start.run}
      >
        <ListRowIcon>
          <KindIcon kind={getBlockKind(step)} />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{title(step)}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>{formatDuration(step.estimatedMinutes)}</ListRowTrailing>
      </ListRowButton>
    </ListGroup>
  );
}

/** The line over the title: the stop's kind, unless its title already says it, and its minutes. */
function StopKicker({ block }: { block: DayStep }) {
  const formatDuration = useFormatDuration();
  const title = useBlockTitle();
  const kindName = useKindName();
  const kind = kindName(getBlockKind(block));

  return (
    <StageKicker detail={formatDuration(block.estimatedMinutes)}>
      {kind === title(block) ? null : kind}
    </StageKicker>
  );
}

/**
 * A cap that holds the next lesson, in the next stop's words: what ran out and what stays free.
 * Kind and minutes show over the title only once the lesson opens again: held, they'd belong to
 * a lesson the screen doesn't offer.
 */
export function LockedWords({
  alternative,
  block,
  limit,
  start,
}: {
  alternative: DayStep | null;
  block: DayStep;
  limit: LessonLimit;
  start: StartAction;
}) {
  const words = useLessonLimitWords(limit);

  return (
    <>
      {words.opened && <StopKicker block={block} />}
      <StageTitle>{words.title}</StageTitle>
      <div className="row-start-5 mt-3 flex flex-col gap-6 lg:mt-4" data-slot="next-stop-limit">
        {words.line && <p className="text-muted-foreground text-base leading-6">{words.line}</p>}
        {alternative && <FreeStep start={start} step={alternative} />}
      </div>
    </>
  );
}

const LINE_CLASS = "text-muted-foreground text-base leading-6 lg:text-xl";

/**
 * The next stop in words: its kind and minutes, its title, and under it the one sentence a ready
 * stop has, or `children` (the wait, a write that failed, a lesson that wasn't written).
 */
export function StopWords({
  block,
  children,
  extra,
  failed,
  isReady,
  line,
  written,
}: {
  block: DayStep;
  children: React.ReactNode;
  extra: React.ReactNode;
  failed: boolean;
  isReady: boolean;
  line: string | null;
  written: boolean;
}) {
  const t = useExtracted();
  const title = useBlockTitle();

  return (
    <>
      <StopKicker block={block} />
      <StageTitle>{title(block)}</StageTitle>

      <div className="row-start-5 mt-3 flex flex-col gap-6 lg:mt-4">
        {isReady && line && <p className={LINE_CLASS}>{line}</p>}

        {failed && (
          <p className={LINE_CLASS} role="status">
            {t("This lesson didn't finish writing.")}
          </p>
        )}

        {isReady && <ReviewIntro block={block} />}
        {isReady && extra}
        <StatusRegion className="sr-only">{written && t("Your lesson is ready.")}</StatusRegion>
        {children}
      </div>
    </>
  );
}
