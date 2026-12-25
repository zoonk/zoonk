"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useLimitText } from "../../_components/comes-back-words";
import { useLiveLimit } from "../../_components/help-limit-notice";
import { ChangeSaveError } from "../../_components/save-error";
import { LogInLink, SignUpLinks, SignUpMainLink } from "../../_components/subscribe-gate";
import { useHeldSlot } from "../../_utils/use-held-slot";
import { type GoalError } from "../goal-errors";
import { OnboardingActions } from "../onboarding-frame";
import { GoalLimitNotice, isPlusGoalLimit } from "./goal-limit-notice";

/** What starting a goal couldn't do. The way on (an account to create) is `GoalActions`' or the alert's. */
export function GoalErrorMessage({ error }: { error: GoalError | null }) {
  const message = useLimitText(error?.message);
  const limit = useLiveLimit(error?.limit ?? null);

  if (!error || (error.limit && !limit)) {
    return null;
  }

  if (error.limit && isPlusGoalLimit(error.limit.reason)) {
    return (
      <div role="alert">
        <GoalLimitNotice limit={error.limit} />
      </div>
    );
  }

  return error.needsAccount ? (
    <p className={cn("text-muted-foreground text-sm", message.hidden && "invisible")} role="alert">
      {message.text}
    </p>
  ) : (
    <ChangeSaveError className={cn(message.hidden && "invisible")}>{message.text}</ChangeSaveError>
  );
}

/** For a screen with no bar: the message with its way on under it. */
export function GoalErrorAlert({
  error,
  signUpHref,
}: {
  error: GoalError | null;
  signUpHref: string;
}) {
  const slot = useHeldSlot<HTMLDivElement>(useLiveLimit(error?.limit ?? null) !== null);

  return (
    <div className="flex flex-col gap-4 [&:not([data-held]):empty]:hidden" ref={slot}>
      <GoalErrorMessage error={error} />
      {error?.needsAccount && (
        <div className="flex flex-col gap-2">
          <SignUpMainLink href={signUpHref} />
          <LogInLink href={signUpHref} />
        </div>
      )}
    </div>
  );
}

/** A goal screen's bar: creating an account takes its actions' place when the goal needs one. */
export function GoalActions({
  children,
  error,
  note,
  signUpHref,
}: {
  children: React.ReactNode;
  error: GoalError | null;
  /** What the main action starts, right above it. */
  note?: React.ReactNode;
  signUpHref: string;
}) {
  return (
    <OnboardingActions note={error?.needsAccount ? undefined : note}>
      {error?.needsAccount ? <SignUpLinks href={signUpHref} /> : children}
    </OnboardingActions>
  );
}
