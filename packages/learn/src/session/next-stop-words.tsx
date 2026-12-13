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
import { type useNextStopStart } from "./next-stop-bar";
import { type NextStopAlternative, type NextStopView } from "./next-stop-screen";
import { useKindName } from "./use-kind-name";

type StartAction = Pick<ReturnType<typeof useNextStopStart>, "busy" | "run">;

/** What stays free while a cap holds the next lesson: the step the wait would offer, as a row that opens it. */
function FreeStep({ start, step }: { start: StartAction; step: NextStopAlternative }) {
  const formatDuration = useFormatDuration();

  return (
    <ListGroup>
      <ListRowButton aria-busy={start.busy || undefined} disabled={start.busy} onClick={start.run}>
        <ListRowIcon>
          <KindIcon kind={step.kind} />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{step.title}</ListRowTitle>
        </ListRowContent>
        {step.minutes && <ListRowTrailing>{formatDuration(step.minutes)}</ListRowTrailing>}
      </ListRowButton>
    </ListGroup>
  );
}

/** The line over the title: the stop's kind, unless its title already says it, and its minutes. */
function StopKicker({ stop }: { stop: NextStopView }) {
  const formatDuration = useFormatDuration();
  const kindName = useKindName();
  const kind = kindName(stop.kind);

  return (
    <StageKicker detail={stop.minutes && formatDuration(stop.minutes)}>
      {kind === stop.title ? null : kind}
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
  limit,
  start,
  stop,
}: {
  alternative: NextStopAlternative | null;
  limit: LessonLimit;
  start: StartAction;
  stop: NextStopView;
}) {
  const words = useLessonLimitWords(limit);

  return (
    <>
      {words.opened && <StopKicker stop={stop} />}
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
  children,
  extra,
  failed,
  isReady,
  stop,
  written,
}: {
  children: React.ReactNode;
  extra: React.ReactNode;
  failed: boolean;
  isReady: boolean;
  stop: NextStopView;
  written: boolean;
}) {
  const t = useExtracted();

  return (
    <>
      <StopKicker stop={stop} />
      <StageTitle>{stop.title}</StageTitle>

      <div className="row-start-5 mt-3 flex flex-col gap-6 lg:mt-4">
        {(isReady || stop.kind === "mock") && stop.line && (
          <p className={LINE_CLASS}>{stop.line}</p>
        )}

        {failed && (
          <p className={LINE_CLASS} role="status">
            {t("This lesson didn't finish writing.")}
          </p>
        )}

        {isReady && stop.about}
        {isReady && extra}
        <StatusRegion className="sr-only">
          {written && (stop.lessonId ? t("Your lesson is ready.") : t("Ready to start."))}
        </StatusRegion>
        {children}
      </div>
    </>
  );
}
