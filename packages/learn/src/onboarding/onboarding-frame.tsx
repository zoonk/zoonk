"use client";

import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode, useLayoutEffect } from "react";
import { EnterButton } from "../_components/enter-button";
import { Eyebrow } from "../_components/eyebrow";
import { CLEAR_OF_PINNED_ACTIONS_CLASS } from "../_components/pinned-actions";
import { ChangeSaveError } from "../_components/save-error";
import { TASK_WRAPPING_ACTION_CLASS, TaskActionBar, TaskActions } from "../_components/task-layout";
import { OnboardingBarRow } from "./onboarding-bar";
import {
  NO_BAR,
  type OnboardingBar,
  OnboardingScreenProvider,
  useOnboardingHost,
  useOnboardingScreen,
  useOnboardingSection,
} from "./onboarding-host";
import { OnboardingScreenPage, OnboardingSectionFrame } from "./onboarding-page";
import { useOnboardingRail } from "./onboarding-rail";
import { OnboardingTaskScreen } from "./onboarding-task";
import { PlanStartNotice, usePlanStartFailure } from "./steps/plan-start-notice";

export { OnboardingEmbedded, OnboardingPage, OnboardingTask } from "./onboarding-host";

const STANDALONE_COLUMN_CLASS =
  "mx-auto w-full max-w-xl px-(--page-gutter) [--page-gutter:--spacing(4)]";

export function OnboardingFrame({
  bar = NO_BAR,
  children,
  failure = null,
  notice = null,
}: {
  bar?: OnboardingBar;
  children: ReactNode;
  /** What the last action couldn't do, said over the screen's actions, where it moves nothing. */
  failure?: ReactNode;
  notice?: ReactNode;
}) {
  const host = useOnboardingHost();

  if (host?.kind === "page" || host?.kind === "task") {
    return (
      <OnboardingScreenProvider value={{ bar, failure, notice }}>
        {children}
      </OnboardingScreenProvider>
    );
  }

  if (host?.kind === "section") {
    return (
      <OnboardingSectionFrame bar={bar} header={host.header} notice={notice}>
        <OnboardingScreenProvider value={{ bar, failure, notice: null }}>
          {children}
        </OnboardingScreenProvider>
      </OnboardingSectionFrame>
    );
  }

  return (
    <div
      className="bg-background text-foreground flex min-h-dvh flex-col"
      data-slot="onboarding-frame"
    >
      <OnboardingBarRow bar={bar} className={cn(STANDALONE_COLUMN_CLASS, "pt-3 sm:pt-4")} />
      {notice}
      <OnboardingScreenProvider value={{ bar, failure, notice: null }}>
        {children}
      </OnboardingScreenProvider>
    </div>
  );
}

export function OnboardingColumn({
  bar,
  children,
  className,
  rail,
  ...props
}: React.ComponentProps<"main"> & {
  /** The screen's actions, the only place they go. Pass `OnboardingActions`. */
  bar?: ReactNode;
  rail?: ReactNode;
}) {
  const host = useOnboardingHost();
  const flowRail = useOnboardingRail();

  if (host?.kind === "task") {
    return (
      <OnboardingTaskScreen backHref={host.backHref} bar={bar} className={className} {...props}>
        {children}
      </OnboardingTaskScreen>
    );
  }

  if (host?.kind === "page") {
    return (
      <OnboardingScreenPage
        backHref={host.backHref}
        barEnd={host.barEnd}
        bottomBar={bar}
        rail={rail === undefined ? flowRail : rail}
      >
        <section
          className={cn(
            "flex w-full min-w-0 flex-1 flex-col gap-6",
            CLEAR_OF_PINNED_ACTIONS_CLASS,
            className,
          )}
          data-slot="onboarding-column"
          {...props}
        >
          {children}
        </section>
      </OnboardingScreenPage>
    );
  }

  if (host?.kind === "section") {
    return (
      <section
        className={cn("flex w-full flex-col gap-6", className)}
        data-slot="onboarding-column"
        {...props}
      >
        {children}
        {bar}
      </section>
    );
  }

  return (
    <main
      className={cn(STANDALONE_COLUMN_CLASS, "flex flex-1 flex-col pt-4 sm:pt-8")}
      data-slot="onboarding-column"
      {...props}
    >
      <div className={cn("flex min-w-0 flex-1 flex-col gap-6 pb-8 lg:pb-16", className)}>
        {children}
      </div>

      {bar}
    </main>
  );
}

export function OnboardingTitle({ children, className, ...props }: React.ComponentProps<"h1">) {
  const section = useOnboardingSection();

  if (section) {
    return (
      <h2
        className={cn("text-xl leading-snug font-semibold outline-none", className)}
        data-slot="onboarding-title"
        tabIndex={-1}
        {...props}
      >
        {children}
      </h2>
    );
  }

  return (
    <h1
      className={cn(
        "text-title wrap-break-word hyphens-auto outline-none [hyphenate-limit-chars:12]",
        className,
      )}
      data-slot="onboarding-title"
      tabIndex={-1}
      {...props}
    >
      {children}
    </h1>
  );
}

export function OnboardingDescription({
  children,
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      className={cn("text-muted-foreground text-sm", className)}
      data-slot="onboarding-description"
      {...props}
    >
      {children}
    </p>
  );
}

/**
 * Named apart, since an exam's name inside a sentence would need an article that depends on the
 * name ("sobre o ENEM", "über den SAT").
 */
export function OnboardingSubject({ children }: { children: string }) {
  return (
    <div className="text-muted-foreground flex flex-col items-start" data-slot="onboarding-subject">
      <Eyebrow className="wrap-break-word">{children}</Eyebrow>
    </div>
  );
}

export function OnboardingHeading({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const host = useOnboardingHost();

  if (host?.kind === "page" || host?.kind === "task") {
    return (
      <div
        className={cn(
          "flex min-w-0 flex-col gap-1 *:data-[slot=eyebrow]:mb-2 *:data-[slot=onboarding-description]:pt-1 *:data-[slot=onboarding-subject]:mb-2",
          className,
        )}
        data-slot="onboarding-heading"
      >
        {children}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-2 *:data-[slot=eyebrow]:mb-1 *:data-[slot=onboarding-subject]:mb-1",
        className,
      )}
    >
      {children}
    </div>
  );
}

type ActionsProps = { children: ReactNode; failed?: boolean; note?: ReactNode };

/**
 * A screen's actions, for `OnboardingColumn`'s `bar`: the other action, then the main one, pinned at
 * the screen's bottom. What the last action couldn't do and a `note` about the actions are said over
 * them, where they move nothing.
 */
export function OnboardingActions({ children, ...props }: ActionsProps) {
  return (
    <OnboardingBottomBar {...props}>
      <TaskActions>{children}</TaskActions>
    </OnboardingBottomBar>
  );
}

/**
 * The next screen's actions sit where the last one's were, so a double tap's second tap would press
 * the next screen's button. Only taps that come as a double tap are dropped: keyboard, assistive and
 * one-at-a-time presses always count.
 */
function ignoreRepeatTap(event: React.MouseEvent) {
  if (event.detail > 1) {
    event.preventDefault();
    event.stopPropagation();
  }
}

/** `OnboardingActions` around a row of the screen's own, such as a question's. */
export function OnboardingBottomBar({ children, failed = false, note }: ActionsProps) {
  const { failure } = useOnboardingScreen();
  const planFailure = usePlanStartFailure();
  const said = failure || failed || note || planFailure;
  const Bar = useOnboardingHost()?.kind === "task" ? TaskActionBar : BottomBar;

  return (
    <Bar
      onClickCapture={ignoreRepeatTap}
      note={
        said && (
          <div className="flex flex-col gap-2">
            {failure}
            {failed && <ChangeSaveError />}
            {note}
            {planFailure && <PlanStartNotice run={planFailure} />}
          </div>
        )
      }
    >
      {children}
    </Bar>
  );
}

/** A quiet line about the actions, for `OnboardingActions`' `note`. */
export function OnboardingActionsNote({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground text-sm lg:text-right">{children}</p>;
}

/** The screen's main action: one look with a lesson's, and Enter presses it. */
export function OnboardingPrimaryButton({
  children,
  ...props
}: Omit<React.ComponentProps<typeof EnterButton>, "enter" | "size">) {
  return <EnterButton {...props}>{children}</EnterButton>;
}

/** The other action, before the main one: Skip, Not now. */
export function OnboardingSecondaryButton({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size" | "variant">) {
  return (
    <Button
      className={cn(TASK_WRAPPING_ACTION_CLASS, className)}
      focusableWhenDisabled
      size="xl"
      variant="outline"
      {...props}
    />
  );
}

/** A link drawn as the action beside the main one. */
export const ONBOARDING_ACTION_LINK_CLASS = {
  other: cn(buttonVariants({ size: "xl", variant: "outline" }), TASK_WRAPPING_ACTION_CLASS),
} as const;

/** The window keeps the scroll of a long screen, so the next one would open past its title. */
export function OnboardingScreenTop() {
  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  return null;
}
