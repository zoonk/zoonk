"use client";

import { BusyIcon, Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { BookOpenIcon, CircleAlertIcon, PlayIcon, WifiOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { ProgressRing } from "../_components/progress-ring";
import { SheetHeader } from "../_components/sheet-header";
import { StatusRegion } from "../_components/status-region";
import { SURFACE_CLASS } from "../_components/surface";
import { useFormatDuration } from "../_utils/time-format";
import { type PressGuard } from "../_utils/use-press-guard";
import { type GenerationKind, getGenerationSeconds } from "../generation/generation-kinds";
import { type GenerationFailure, type GenerationRun } from "../generation/generation-run";
import { useGenerationProgress } from "../generation/generation-wait";
import { useReportFailure } from "../generation/use-report-failure";
import { LearnLink } from "../learn-link";
import { getRunStartedAt } from "../onboarding/steps/setup-wait";
import { useTryLessonWords } from "../sample-lessons/sample-lessons";

const LINE_CLASS = "flex w-full min-w-0 items-center gap-3 p-3 text-left";

const PRESS_CLASS =
  "hover:bg-muted/60 focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] focus-visible:ring-inset";

const MARK_CLASS = "flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-4";

const SECONDS_PER_MINUTE = 60;

/** Something still being written never draws a full ring, which means done. */
const MOST_SHARE = 0.9;

/** Past this the estimate is nearly spent, and a minute more would be a promise. */
const LAST_SECONDS = 15;

function getMinutesLeft({ seconds, value }: { seconds: number; value: number }) {
  const left = seconds * (1 - value / 100);
  return left < LAST_SECONDS ? null : Math.ceil(left / SECONDS_PER_MINUTE);
}

/**
 * True once `endsAt` has passed, timed from now whenever it moves: a reconnect that reads the
 * server's clock again moves it a little, and the time shown still ends on that deadline.
 */
function useRanOut(endsAt: number): boolean {
  const [ranOut, setRanOut] = useState(false);

  useEffect(() => {
    if (ranOut) {
      return;
    }

    const timer = setTimeout(() => setRanOut(true), Math.max(0, endsAt - Date.now()));
    return () => clearTimeout(timer);
  }, [endsAt, ranOut]);

  return ranOut;
}

/**
 * What's left of a wait that usually takes `seconds`, read from its ring's `value`. The ring only
 * eases toward its end, so once the estimate has run out by the clock (`endsAt`) no time is shown.
 */
export function useMinutesLeft({
  endsAt,
  seconds,
  value,
}: {
  endsAt: number;
  seconds: number;
  value: number;
}): number | null {
  return useRanOut(endsAt) ? null : getMinutesLeft({ seconds, value });
}

/** A run's ring and minutes left, timed from its first step or, before one, this screen's opening. */
export function useRunWait({ kind, run }: { kind: GenerationKind; run: GenerationRun }) {
  const since = useMountTime().getTime();
  const value = useGenerationProgress({ kind, run, since });
  const seconds = getGenerationSeconds(kind);
  const endsAt = (getRunStartedAt(run) ?? since) + seconds * MS_PER_SECOND;
  const minutes = useMinutesLeft({ endsAt, seconds, value });

  return { minutes, value };
}

export function WaitPanel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(SURFACE_CLASS, "flex flex-col overflow-clip", className)}
      data-slot="wait-strip"
    >
      {children}
    </div>
  );
}

export function WaitStrip({
  children,
  label,
  minutes,
  steps,
  value,
}: {
  children?: ReactNode;
  label: string;
  minutes: number | null;
  steps: ReactNode;
  value: number;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return (
    <WaitPanel>
      <Drawer>
        <DrawerTrigger className={cn(LINE_CLASS, PRESS_CLASS)}>
          <ProgressRing
            className="text-success-text size-10"
            moving={minutes === null}
            share={Math.min(value / 100, MOST_SHARE)}
          >
            <BookOpenIcon aria-hidden="true" className="size-4" />
          </ProgressRing>
          <span className="min-w-0 flex-1 text-sm font-medium wrap-break-word">{label}</span>
          {minutes !== null && (
            <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
              {t({
                description: "How long is left of a short wait, such as about 2 min.",
                message: "about {time}",
                values: { time: formatDuration(minutes) },
              })}
            </span>
          )}
        </DrawerTrigger>

        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{label}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-4">{steps}</DrawerContent>
        </DrawerPopup>
      </Drawer>
      {children}
    </WaitPanel>
  );
}

/** Never a check, which means done: what's ready is something to play. */
export function ReadyMark({ arrives = false }: { arrives?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        MARK_CLASS,
        "bg-background text-success-text ring-success ring-2 ring-inset",
        arrives && "animate-settle",
      )}
    >
      <BusyIcon className="size-4">
        <PlayIcon className="size-full" />
      </BusyIcon>
    </span>
  );
}

/** Says lesson 1 is ready to a screen reader, once, when it got ready while this wait was open. */
export function LessonOneReadyStatus({ ready }: { ready: boolean }) {
  const t = useExtracted();
  const openedReady = useFirstValue(ready);

  return (
    <StatusRegion className="sr-only">
      {ready && !openedReady && t("Lesson 1 is ready")}
    </StatusRegion>
  );
}

/** `arrives` lands its mark, once, for what became ready while the learner was here. */
export function ReadyStrip({
  arrives = false,
  children,
  facts,
  href,
  pressGuard,
  title,
}: {
  arrives?: boolean;
  children?: ReactNode;
  facts?: ReactNode;
  /** Opens it, on a strip that is a way in itself; without one the bar has the only way in. */
  href?: string;
  /** For a strip whose steps a tap showed until now. */
  pressGuard?: PressGuard;
  title: string;
}) {
  const className = cn(LINE_CLASS, "bg-success/10");

  const face = (
    <>
      <ReadyMark arrives={arrives} />
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-sm font-medium wrap-break-word">{title}</span>
        {facts}
      </span>
    </>
  );

  return (
    <WaitPanel>
      {href ? (
        <div className="contents" {...pressGuard}>
          <LearnLink
            className={cn(className, PRESS_CLASS, "hover:bg-success/15 relative")}
            href={href}
            lessonWritten
          >
            {face}
          </LearnLink>
        </div>
      ) : (
        <div className={className}>{face}</div>
      )}
      {children}
    </WaitPanel>
  );
}

export function LessonOneFacts({ minutes }: { minutes: number }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return (
    <span className="text-muted-foreground font-mono text-xs tabular-nums">
      {t({
        description: "Under the title of the first lesson of the learner's plan.",
        message: "Lesson 1 · {time}",
        values: { time: formatDuration(minutes) },
      })}
    </span>
  );
}

export function StoppedStrip({
  children,
  failure,
  retry,
}: {
  children?: ReactNode;
  failure: GenerationFailure;
  retry?: () => void;
}) {
  const t = useExtracted();
  useReportFailure(failure);
  const lost = failure === "connection";
  const Icon = lost ? WifiOffIcon : CircleAlertIcon;

  return (
    <WaitPanel>
      <div className={LINE_CLASS} role="alert">
        <span
          aria-hidden="true"
          className={cn(
            MARK_CLASS,
            "bg-warning/12 text-warning-text ring-warning ring-2 ring-inset",
          )}
        >
          <Icon />
        </span>
        <span className="min-w-0 flex-1 text-sm font-medium wrap-break-word">
          {lost
            ? t("Connection lost")
            : t({
                description:
                  "The title of a notice over something being prepared for the learner (a lesson, a list, a map) that failed or never started. A Try again button follows.",
                message: "Something went wrong on our side",
              })}
        </span>
        {retry && (
          <Button onClick={retry} size="sm" variant="outline">
            {lost ? t("Reconnect") : t("Try again")}
          </Button>
        )}
      </div>
      {children}
    </WaitPanel>
  );
}

export function TryLessonRow({ onOpen }: { onOpen: () => void }) {
  const words = useTryLessonWords();

  return (
    <button
      className={cn(
        "min-h-control flex w-full items-center gap-3 border-t px-3 text-sm",
        PRESS_CLASS,
      )}
      data-slot="try-lesson"
      onClick={onOpen}
      type="button"
    >
      <span className="flex w-10 shrink-0 justify-center">
        <PlayIcon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0 flex-1 text-left wrap-break-word">{words}</span>
      <RowChevron />
    </button>
  );
}
