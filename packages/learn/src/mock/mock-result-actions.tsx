"use client";

import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type RefObject, useEffect, useEffectEvent } from "react";
import { useStepsShown } from "../_components/steps-context";
import { type KeptStepsPlace } from "../_components/use-steps-place";
import { LearnLink } from "../learn-link";
import { type ResultPage } from "../session/story/result-story";
import { TaskMainButton, TaskMainLink } from "../shell/task-frame";
import { useMockScreen } from "./mock-context";

/** The finished mock whose mistakes can be practiced now; null when it has none left to practice. */
function usePracticedMock(): string | null {
  const { mockId, practiceAvailable } = useMockScreen().runner.view;
  return practiceAvailable ? mockId : null;
}

/** `quiet`: drawn as the bar's quiet way on, named so, beside a main action or past a wait. */
export function MockResultActions({ quiet }: { quiet?: string }) {
  const t = useExtracted();
  const { hrefs } = useMockScreen();
  const mockId = usePracticedMock();

  const practice = t({
    description: "Opens practice on the mistakes that are ready to fix.",
    id: "practiceMistakesAction",
    message: "Practice mistakes",
  });

  if (quiet) {
    const outline = buttonVariants({ size: "xl", variant: "outline" });

    return (
      <>
        <LearnLink className={outline} href={hrefs.continue}>
          {quiet}
        </LearnLink>
        {mockId && (
          <LearnLink className={outline} href={hrefs.mistakes(mockId)}>
            {practice}
          </LearnLink>
        )}
      </>
    );
  }

  return mockId ? (
    <TaskMainLink href={hrefs.mistakes(mockId)}>{practice}</TaskMainLink>
  ) : (
    <TaskMainLink href={hrefs.continue}>{t("Continue")}</TaskMainLink>
  );
}

/**
 * The way on without reviewing, named as every result's way on is: the bar's second action,
 * outlined beside the main one. On a phone it takes the line above, since a translated pair
 * doesn't fit one row with the way back.
 */
export function MockResultContinue() {
  const t = useExtracted();
  const { hrefs } = useMockScreen();

  if (!usePracticedMock()) {
    return null;
  }

  return (
    <LearnLink className={buttonVariants({ size: "xl", variant: "outline" })} href={hrefs.continue}>
      {t("Continue")}
    </LearnLink>
  );
}

/**
 * The report's way on, or with `quiet` the quiet one beside a step's own action, named so. Pressed
 * while the mock still settles, it waits (`onQueue`, with the screens the report showed) and
 * `QueuedWayOn` takes it on: to what the mock earned, or out of the report when it earned nothing.
 */
export function MockFinalAction({
  exit,
  onQueue,
  page,
  queued,
  quiet,
}: {
  exit: RefObject<HTMLAnchorElement | null>;
  onQueue: (shown: number) => void;
  page: ResultPage;
  queued: boolean;
  quiet?: string;
}) {
  const t = useExtracted();
  const { hrefs, runner } = useMockScreen();
  const shown = useStepsShown();
  const outline = buttonVariants({ size: "xl", variant: "outline" });

  if (runner.view.settling || (queued && page.advance)) {
    return quiet ? (
      <Button busy={queued} onClick={() => onQueue(shown)} size="xl" variant="outline">
        {quiet}
      </Button>
    ) : (
      <TaskMainButton busy={queued} onClick={() => onQueue(shown)}>
        {t("Continue")}
      </TaskMainButton>
    );
  }

  if (queued) {
    return quiet ? (
      <LearnLink busy className={outline} href={hrefs.continue} ref={exit}>
        {quiet}
      </LearnLink>
    ) : (
      <TaskMainLink busy href={hrefs.continue} ref={exit}>
        {t("Continue")}
      </TaskMainLink>
    );
  }

  if (quiet) {
    return page.renderQuiet?.(quiet) ?? <MockResultActions quiet={quiet} />;
  }

  return page.next ?? <MockResultActions />;
}

/** The report's kept place, where a move of the learner's own takes back a way on still waiting. */
export function cancelOnMove(kept: KeptStepsPlace, cancel: () => void): KeptStepsPlace {
  return {
    keep: (place) => {
      cancel();
      kept.keep(place);
    },
    place: kept.place,
  };
}

/**
 * Goes on once the mock settles after its way on was pressed while it still did. It sits beside the
 * steps, so it keeps the press while the bar it came from changes (a late grade opening its
 * feedback), and spends it once (`onDone`): coming back to the report later stays there.
 */
export function QueuedWayOn({
  exit,
  onDone,
  page,
  queued,
}: {
  exit: RefObject<HTMLAnchorElement | null>;
  onDone: () => void;
  page: ResultPage;
  /** The screens the report showed when it was pressed; null until then. */
  queued: number | null;
}) {
  const { settling } = useMockScreen().runner.view;

  const goOn = useEffectEvent((shown: number) => {
    onDone();

    if (page.advance) {
      page.advance(shown);
    } else {
      exit.current?.click();
    }
  });

  useEffect(() => {
    if (queued !== null && !settling) {
      goOn(queued);
    }
  }, [queued, settling]);

  return null;
}
