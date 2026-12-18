"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef } from "react";
import { useStepsShown } from "../_components/steps";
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
 * The report's way on. Continue pressed while the mock still settles waits, then goes on by itself:
 * to what the mock earned, or out of the report when it earned nothing.
 */
export function MockFinalAction({
  onQueue,
  page,
  queued,
}: {
  onQueue: () => void;
  page: ResultPage;
  queued: boolean;
}) {
  const t = useExtracted();
  const { hrefs, runner } = useMockScreen();
  const shown = useStepsShown();
  const exit = useRef<HTMLAnchorElement>(null);
  const { settling } = runner.view;

  const goOn = useEffectEvent(() => {
    if (page.advance) {
      page.advance(shown);
    } else {
      exit.current?.click();
    }
  });

  useEffect(() => {
    if (queued && !settling) {
      goOn();
    }
  }, [queued, settling]);

  if (settling || (queued && page.advance)) {
    return (
      <TaskMainButton busy={queued} onClick={onQueue}>
        {t("Continue")}
      </TaskMainButton>
    );
  }

  if (queued) {
    return (
      <TaskMainLink busy href={hrefs.continue} ref={exit}>
        {t("Continue")}
      </TaskMainLink>
    );
  }

  return page.next ?? <MockResultActions />;
}
