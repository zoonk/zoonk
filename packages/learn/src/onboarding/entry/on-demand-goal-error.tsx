"use client";

import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type GoalError } from "../goal-errors";

const goalError = createOnDemand(() => import("./goal-error"));

/** For when someone starts on what may be refused: a lost connection couldn't bring it then. */
export function loadGoalError(): void {
  void goalError.load();
}

/** `GoalErrorAlert` on a page most people only read. */
export function OnDemandGoalErrorAlert({
  error,
  signUpHref,
}: {
  error: GoalError | null;
  signUpHref: string;
}) {
  const Alert = goalError.useModule({ enabled: error !== null })?.GoalErrorAlert;
  return Alert ? <Alert error={error} signUpHref={signUpHref} /> : null;
}

/** `GoalErrorMessage` in such a page's bar. */
export function OnDemandGoalErrorMessage({ error }: { error: GoalError | null }) {
  const Message = goalError.useModule({ enabled: error !== null })?.GoalErrorMessage;
  return Message ? <Message error={error} /> : null;
}
