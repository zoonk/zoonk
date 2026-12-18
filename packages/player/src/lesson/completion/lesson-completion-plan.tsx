"use client";

import { type LibraryLessonCompletion } from "@zoonk/core/lesson-player/contract";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActionBar, TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { BuddySays, OnboardingBuddyProvider } from "@zoonk/learn/onboarding/buddy-says";
import { type GuideStepRow, GuideSteps } from "@zoonk/learn/onboarding/guide-steps";
import { ONBOARDING_ACTION_LINK_CLASS } from "@zoonk/learn/onboarding/onboarding-frame";
import { usePersonalizeDetail } from "@zoonk/learn/onboarding/personalize-detail";
import { BookOpenIcon, MapIcon, SlidersHorizontalIcon, TargetIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLessonPlayerConfig } from "../lesson-player-context";

export type PlanReveal = NonNullable<LibraryLessonCompletion["planReveal"]>;

/** The press that counts "See your plan", the host's own when it plays a finished mission first. */
export function SeePlanLink({ reveal }: { reveal: PlanReveal }) {
  const t = useExtracted();
  const { linkComponent: LinkComponent, routes, slots } = useLessonPlayerConfig();

  if (slots.seePlan) {
    return slots.seePlan(reveal);
  }

  return (
    <EnterLink href={routes.seePlan(reveal.goalId)} link={LinkComponent}>
      <TaskActionLabel>{t("See plan")}</TaskActionLabel>
    </EnterLink>
  );
}

/**
 * Lesson 1's bar. With the plan's questions put off, Personalize is offered once as the main action
 * and See plan sits quiet above it; otherwise See plan is the one action.
 */
export function SeePlanAction({ reveal }: { reveal: PlanReveal }) {
  const t = useExtracted();
  const { linkComponent: LinkComponent, routes } = useLessonPlayerConfig();
  const personalizes = reveal.questionsLater && routes.personalize;

  if (!personalizes) {
    return (
      <TaskActionBar>
        <TaskActions>
          <SeePlanLink reveal={reveal} />
        </TaskActions>
      </TaskActionBar>
    );
  }

  return (
    <TaskActionBar>
      <TaskActions className="max-lg:flex-col max-lg:flex-nowrap max-lg:items-stretch">
        <LinkComponent
          className={ONBOARDING_ACTION_LINK_CLASS.other}
          href={routes.seePlan(reveal.goalId)}
        >
          <TaskActionLabel>{t("See plan")}</TaskActionLabel>
        </LinkComponent>
        <EnterLink href={personalizes(reveal.goalId)} link={LinkComponent}>
          <TaskActionLabel>
            {t({
              description:
                "[personalize] The button that asks the optional questions shaping the plan. Verb.",
              message: "Personalize",
            })}
          </TaskActionLabel>
        </EnterLink>
      </TaskActions>
    </TaskActionBar>
  );
}

function useLessonOneSteps({
  lessonTitle,
  reveal,
}: {
  lessonTitle: string;
  reveal: PlanReveal;
}): GuideStepRow[] {
  const t = useExtracted();
  const personalizeDetail = usePersonalizeDetail();
  const later = reveal.questionsLater;

  return [
    { icon: TargetIcon, key: "goal", state: "done", title: reveal.goalTitle },
    {
      detail: personalizeDetail(reveal),
      icon: SlidersHorizontalIcon,
      key: "personalize",
      state: later ? "current" : "done",
      title: t({
        description:
          "[mission-step] The step of the first mission that asks the optional questions shaping the plan.",
        id: "personalizeStep",
        message: "Personalize",
      }),
    },
    { icon: BookOpenIcon, key: "lesson", state: "done", title: lessonTitle },
    {
      detail: t("What to study next"),
      icon: MapIcon,
      key: "plan",
      state: later ? "todo" : "current",
      title: t("See your plan"),
    },
  ];
}

/**
 * Lesson 1's end, top-aligned like every onboarding screen: its title and the buddy's line, then
 * the goal's steps, the plan next or, with the questions put off, Personalize.
 */
export function LessonOneEnd({ reveal }: { reveal: PlanReveal }) {
  const t = useExtracted();
  const { buddy, lesson } = useLessonPlayerConfig();
  const steps = useLessonOneSteps({ lessonTitle: lesson.title, reveal });

  return (
    <OnboardingBuddyProvider buddy={buddy ?? null}>
      <div className="flex w-full flex-col gap-6 self-start" data-slot="lesson-one-end">
        <div className="flex flex-col gap-1">
          <h2 className="text-title outline-none">{t("Lesson 1 done")}</h2>
          <BuddySays>
            {reveal.questionsLater
              ? t("Tell me what you know so I can adjust the lessons ahead.")
              : t("Let’s see what comes after your first lesson.")}
          </BuddySays>
        </div>
        <GuideSteps steps={steps} />
      </div>
    </OnboardingBuddyProvider>
  );
}
