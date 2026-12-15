"use client";

import { BackLink, PageTopBar, PageTopRow } from "@zoonk/ui/components/page-top";
import { useEscapeClick } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { StepDots } from "../_components/step-dots";
import { TaskClose } from "../_components/task-close";
import { getSetupProgress } from "./_utils/setup-progress";
import { type OnboardingBar } from "./onboarding-host";

export const BAR_MIDDLE_CLASS = "w-full";

/** One display for the whole setup: the questions about the learner share one dash. */
export function stepBarProgress(state: Parameters<typeof getSetupProgress>[0]) {
  const setup = getSetupProgress(state);

  return (
    setup && <StepDots className={BAR_MIDDLE_CLASS} current={setup.current} total={setup.total} />
  );
}

function BackButton({
  disabled,
  label,
  onBack,
}: {
  disabled?: boolean;
  label?: string;
  onBack: () => void;
}) {
  const t = useExtracted();
  const ref = useEscapeClick<HTMLButtonElement>();

  return (
    <BackLink
      aria-label={label ? t("Back to {page}", { page: label }) : t("Back")}
      render={<button disabled={disabled} onClick={onBack} ref={ref} type="button" />}
    >
      <span className="lg:hidden">{t("Back")}</span>
      <span className="hidden lg:inline">{label ?? t("Back")}</span>
    </BackLink>
  );
}

export function OnboardingBarRow({ bar, className }: { bar: OnboardingBar; className?: string }) {
  return (
    <PageTopRow
      actions={bar.end}
      back={
        bar.onBack && (
          <BackButton disabled={bar.backDisabled} label={bar.backLabel} onBack={bar.onBack} />
        )
      }
      className={cn("w-full not-has-[a,button,[data-slot=step-dots]]:hidden", className)}
      middle={bar.middle}
    />
  );
}

export function OnboardingPageBar({
  backHref,
  bar,
  barEnd,
}: {
  backHref: string;
  bar: OnboardingBar;
  barEnd: ReactNode;
}) {
  return (
    <PageTopBar
      actions={
        <>
          {bar.end}
          {barEnd}
        </>
      }
      middle={bar.middle}
      back={
        <>
          {/* `data-onboarding-bar` keeps the frame's first paint from drawing the tab bar under onboarding. */}
          <span className="contents" data-onboarding-bar="" />
          {bar.onBack ? (
            <BackButton disabled={bar.backDisabled} label={bar.backLabel} onBack={bar.onBack} />
          ) : (
            <TaskClose
              beforeExit={() => {
                bar.onClose?.();
                return null;
              }}
              className="lg:@min-[50rem]/onboarding:[--edge-under:0px]"
              busy={bar.leave?.busy}
              disabled={bar.leave?.disabled}
              href={backHref}
              onPress={bar.leave?.onPress}
              toApp
            />
          )}
        </>
      }
    />
  );
}
