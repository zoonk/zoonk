"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  type LessonLimit,
  needsAccount,
  useLessonLimitWords,
} from "../_components/help-limit-notice";
import { KindIcon } from "../_components/kind-tile";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { StageTitle } from "../_components/stage";
import { StatusRegion } from "../_components/status-region";
import { useFormatDuration } from "../_utils/time-format";
import { type useNextStopStart } from "./next-stop-bar";
import { type NextStopAlternative, type NextStopView } from "./next-stop-screen";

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

/**
 * Everything under the title, in a room of one height: what doesn't fit runs on down the screen, so
 * a wait that ends, a cap that lifts or a row that opens never moves the mark and the title.
 */
function UnderTitle({ children, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className="row-start-5 mt-3 h-22 w-full self-start lg:mt-4 lg:h-26 [@media(height<36em)]:h-auto"
      {...props}
    >
      <div className="flex flex-col gap-6 pb-8 *:not-[p]:text-start">{children}</div>
    </div>
  );
}

const LINE_CLASS = "text-muted-foreground text-base leading-6 text-balance lg:text-xl";

function StopFacts({ facts }: Pick<NextStopView, "facts">) {
  return (
    facts && (
      <p
        className="text-muted-foreground font-mono text-xs tabular-nums not-first:-mt-3 first:mt-5 lg:text-sm"
        data-slot="next-stop-facts"
      >
        {facts}
      </p>
    )
  );
}

/**
 * A cap that holds the next lesson, in the next stop's words: what ran out and what stays free.
 * Its size shows only once the lesson opens again: held, it would belong to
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
  const t = useExtracted();
  const words = useLessonLimitWords(limit);

  // What waits is the lesson itself, a free account away: its title and size stay.
  if (needsAccount(limit)) {
    return (
      <>
        <StageTitle>{stop.title}</StageTitle>
        <UnderTitle data-slot="next-stop-limit">
          <p className={LINE_CLASS}>
            {t("Keep going with a free account. Everything you learned comes with you.")}
          </p>
          <StopFacts facts={stop.facts} />
        </UnderTitle>
      </>
    );
  }

  return (
    <>
      <StageTitle>{words.title}</StageTitle>
      <UnderTitle data-slot="next-stop-limit">
        {words.line && (
          <p
            className={cn(
              "text-muted-foreground text-sm lg:text-base",
              words.provisional && "invisible",
            )}
          >
            {words.line}
          </p>
        )}
        {words.opened && <StopFacts facts={stop.facts} />}
        {alternative && <FreeStep start={start} step={alternative} />}
      </UnderTitle>
    </>
  );
}

/**
 * The next stop in words: its title, and under it a ready stop's size, or `children` (the wait, a
 * write that failed, a lesson that wasn't written).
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
  extra?: React.ReactNode;
  failed: boolean;
  isReady: boolean;
  stop: Pick<NextStopView, "about" | "facts" | "kind" | "lessonId" | "line" | "title">;
  written: boolean;
}) {
  const t = useExtracted();

  return (
    <>
      <StageTitle>{stop.title}</StageTitle>

      <UnderTitle>
        {(isReady || stop.kind === "mock") && stop.line && (
          <p className={LINE_CLASS}>{stop.line}</p>
        )}

        {(isReady || stop.kind === "mock") && <StopFacts facts={stop.facts} />}

        {isReady && stop.about}
        {isReady && extra}
        <StatusRegion className={failed ? undefined : "sr-only"}>
          {failed && (
            <p className={cn(LINE_CLASS, "text-center")}>
              {stop.lessonId
                ? t("We couldn’t get this lesson ready")
                : t("We couldn’t get this ready")}
            </p>
          )}
          {written && (stop.lessonId ? t("Your lesson is ready.") : t("Ready to start."))}
        </StatusRegion>
        {children}
      </UnderTitle>
    </>
  );
}
