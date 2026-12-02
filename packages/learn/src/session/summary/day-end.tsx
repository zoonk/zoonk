"use client";

import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { playSound } from "@zoonk/ui/lib/sounds";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  QuestionActions,
  QuestionBack,
  QuestionMainAction,
} from "../../_components/question-actions";
import { Stage } from "../../_components/stage";
import { StepDots } from "../../_components/step-dots";
import { TaskActionBar } from "../../_components/task-layout";
import { useLearnAnalytics } from "../../learn-context";
import { SavePlanNote } from "../../onboarding/save-plan-note";
import { useReminderClaim } from "../../reminders/reminder-offer";
import { TaskMainLink } from "../../shell/task-frame";
import { StoryFrame } from "../story/story-frame";
import { useStoryHost } from "../story/story-host";
import { type DayScreen, DoneForToday, GoalNumber, Tomorrow, useGoalRise } from "./day-screens";
import { SeeMistakesLink } from "./summary-actions";
import { useSessionSummary } from "./summary-context";

function useTitleFocus(index: number) {
  const stage = useRef<HTMLDivElement>(null);
  const shown = useRef(index);

  useEffect(() => {
    if (shown.current === index) {
      return;
    }

    shown.current = index;

    stage.current
      ?.querySelector<HTMLElement>("[data-slot=stage-title]")
      ?.focus({ preventScroll: true });
  }, [index]);

  return stage;
}

function getDayScreens({ hasGoal, hasTomorrow }: { hasGoal: boolean; hasTomorrow: boolean }) {
  const screens: DayScreen[] = ["dayDone"];

  if (hasGoal) {
    screens.push("dayGoal");
  }

  if (hasTomorrow) {
    screens.push("dayTomorrow");
  }

  return screens;
}

/**
 * Where the learner is in the day's end. A first visit plays each screen once, as Continue opens
 * it, and reports it; going back, or any later visit, shows it still and silent.
 */
function useDayEnd(firstVisit: boolean) {
  const { reminder, reminderActions, summary } = useSessionSummary();
  const host = useStoryHost();
  const { track } = useLearnAnalytics();
  const rise = useGoalRise();
  const offer = useFirstValue(summary.reminderOffer);
  const claim = useReminderClaim(reminderActions?.claim);
  const asksReminder = Boolean(reminder && reminderActions && offer);

  const screens = getDayScreens({
    hasGoal: rise !== null,
    hasTomorrow: Boolean(summary.tomorrow) || asksReminder,
  });

  const [position, setPosition] = useState({ arrives: firstVisit, index: 0 });
  const [furthest, setFurthest] = useState(0);
  const index = Math.min(position.index, screens.length - 1);
  const screen = screens[index] ?? "dayDone";

  const report = (shown: number) => {
    track({
      name: "Story Screen Shown",
      properties: {
        length: screens.length,
        position: shown + 1,
        screen: screens[shown] ?? "dayDone",
      },
    });
  };

  const opened = useRef(false);

  const open = useEffectEvent(() => {
    if (opened.current || !firstVisit) {
      return;
    }

    opened.current = true;
    report(0);
    playSound("day", { silent: !host?.soundsEnabled });
  });

  useEffect(() => {
    open();
  }, []);

  const go = (next: number) => {
    const fresh = firstVisit && next > furthest;

    if (screens[next] === "dayTomorrow") {
      claim.claimOnce();
    }

    if (fresh) {
      setFurthest(next);
      report(next);
    }

    setPosition({ arrives: fresh, index: next });
  };

  return {
    arrives: position.arrives,
    // A guest's reminder row already asks for the account, so the bar doesn't ask again.
    asksInRow: screen === "dayTomorrow" && asksReminder,
    claim: claim.status,
    go,
    index,
    last: index >= screens.length - 1,
    rise,
    screen,
    total: screens.length,
  };
}

function FinishLink({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <TaskMainLink data-slot="question-main-action" href={href}>
      {t("Finish")}
    </TaskMainLink>
  );
}

function DayEndBar({
  asksInRow,
  index,
  last,
  onGo,
}: {
  asksInRow: boolean;
  index: number;
  last: boolean;
  onGo: (index: number) => void;
}) {
  const { exitHref, mistakesHref, signUpHref, summary } = useSessionSummary();
  const savePlan = last && !asksInRow ? signUpHref : null;
  const mistakes = last && summary.mistakesSaved > 0 ? mistakesHref : null;

  return (
    <TaskActionBar note={savePlan && <SavePlanNote signUpHref={savePlan} />}>
      <QuestionActions>
        <QuestionBack disabled={index === 0} onClick={() => onGo(index - 1)} />

        {mistakes !== null && <SeeMistakesLink href={mistakes} />}

        {last ? (
          <FinishLink href={exitHref} />
        ) : (
          <QuestionMainAction action="continue" onPress={() => onGo(index + 1)} />
        )}
      </QuestionActions>
    </TaskActionBar>
  );
}

/**
 * The day's end, in Up next's place after the last task: Done for today, the goal's number when
 * today raised it, then Tomorrow with the reminder. The last screen there is owns Finish.
 */
export function DayEnd({ firstVisit }: { firstVisit: boolean }) {
  const { exitHref } = useSessionSummary();
  const day = useDayEnd(firstVisit);
  const stage = useTitleFocus(day.index);

  return (
    <StoryFrame
      bar={<DayEndBar asksInRow={day.asksInRow} index={day.index} last={day.last} onGo={day.go} />}
      dots={day.total > 1 ? <StepDots current={day.index} total={day.total} /> : null}
      exitHref={exitHref}
    >
      <CelebrationScope play={day.arrives}>
        <Stage
          align={day.screen === "dayTomorrow" ? "start" : "center"}
          data-beat={day.screen}
          key={day.screen}
          ref={stage}
        >
          {day.screen === "dayDone" && <DoneForToday arrives={day.arrives} />}
          {day.screen === "dayGoal" && day.rise && (
            <GoalNumber arrives={day.arrives} rise={day.rise} />
          )}
          {day.screen === "dayTomorrow" && <Tomorrow claim={day.claim} />}
        </Stage>
      </CelebrationScope>
    </StoryFrame>
  );
}
