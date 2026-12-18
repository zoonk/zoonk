"use client";

import { Button } from "@zoonk/ui/components/button";
import { CelebrationScope, useCelebration } from "@zoonk/ui/hooks/use-celebration";
import { playSound } from "@zoonk/ui/lib/sounds";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { StepDots } from "../../_components/step-dots";
import { useStepsShown } from "../../_components/steps-context";
import { TaskHeaderTitle } from "../../_components/task-header";
import { type KeptStepsPlace, type StepsPlace } from "../../_components/use-steps-place";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { useLearnAnalytics } from "../../learn-context";
import { TaskMainButton } from "../../shell/task-frame";
import { type StudyMomentView } from "../session-types";
import { SessionStory } from "./session-story";
import { Story, type StoryOpening } from "./story";
import { type StoryBeat } from "./story-beats";
import { useStoryHost } from "./story-host";

/** A result's own page is the task's Done: it plays Done's sound once, for the press that opened it. */
function DoneSound() {
  const arrives = useCelebration();
  const silent = !useStoryHost()?.soundsEnabled;

  useEffect(() => {
    if (arrives) {
      playSound("done", { silent });
    }
  }, [arrives, silent]);

  return null;
}

function EarnedContinue({ next, quiet }: { next: (shown: number) => void; quiet?: string }) {
  const t = useExtracted();
  const shown = useStepsShown();

  if (quiet) {
    return (
      <Button size="xl" variant="outline" onClick={() => next(shown)}>
        {quiet}
      </Button>
    );
  }

  return <TaskMainButton onClick={() => next(shown)}>{t("Continue")}</TaskMainButton>;
}

/** What a result's page passes its `Steps` so the earned screens read as the same flow. */
export type ResultPage = {
  /** Goes on into what was earned, as `next`'s press does; null when nothing follows. */
  advance: ((shown: number) => void) | null;
  after: number;
  /** Where the result's steps were left, so coming back from what it earned retraces the way in. */
  kept: KeptStepsPlace;
  startAtEnd: boolean;
  /** Continue into what was earned, in place of the result's own way on; null when nothing follows. */
  next: ReactNode;
  /** `next` drawn quiet and named `label`, as `Steps` asks for its quiet way on. */
  renderQuiet?: (label: string) => ReactNode;
};

/**
 * The header of a result page that is one screen: its title, over the story's dots with the first
 * one lit where earned screens follow. A page of several steps draws its own through `Steps`.
 */
export function ResultHeaderTitle({ page, title }: { page: ResultPage; title: string }) {
  return (
    <span className="flex max-w-full min-w-0 flex-col items-center gap-1.5">
      <TaskHeaderTitle title={title} />
      {page.after > 0 && <StepDots current={0} total={page.after + 1} />}
    </span>
  );
}

/**
 * A result with a page of its own (a mock's report, a call's stars, a test's score), then what the
 * task earned one screen each. The way on moves to the last screen there is. A stop
 * of the goal's set, which carries what comes next (`moment`), ends on Up next like any other.
 */
export function ResultStory({
  buddy,
  children,
  earned,
  exitHref,
  goalId = null,
  headless = false,
  moment,
  openingSound = true,
  wayOn,
  wayOnSecondary,
}: {
  buddy: LearnBuddy | null | undefined;
  children: (page: ResultPage) => ReactNode;
  earned: readonly StoryBeat[];
  exitHref: string;
  goalId?: string | null;
  /** Under a header the host keeps, the earned screens draw none of their own. */
  headless?: boolean;
  moment?: StudyMomentView;
  /** False where the task already played Done's sound as it finished. */
  openingSound?: boolean;
  wayOn: ReactNode;
  wayOnSecondary?: ReactNode;
}) {
  const { track } = useLearnAnalytics();
  const [keptPlace, setKeptPlace] = useState<StepsPlace | null>(null);

  const renderOpening = ({ after, next, returned }: StoryOpening) => (
    <CelebrationScope play={!returned}>
      {openingSound && <DoneSound />}
      {children({
        advance: next ?? null,
        after,
        kept: { keep: setKeptPlace, place: keptPlace },
        next: next ? <EarnedContinue next={next} /> : null,
        renderQuiet: next ? (label) => <EarnedContinue next={next} quiet={label} /> : undefined,
        startAtEnd: returned,
      })}
    </CelebrationScope>
  );

  if (moment) {
    return (
      <SessionStory
        beats={earned}
        buddy={buddy ?? null}
        exitHref={exitHref}
        lastActions={wayOn}
        lastSecondAction={wayOnSecondary}
        moment={moment}
        renderOpening={renderOpening}
      />
    );
  }

  return (
    <Story
      beats={earned}
      exitHref={exitHref}
      facts={{ buddy: buddy ?? null, goalId, testedOut: false }}
      headless={headless}
      lastActions={wayOn}
      lastSecondAction={wayOnSecondary}
      live
      renderOpening={renderOpening}
      track={track}
    />
  );
}
