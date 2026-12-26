"use client";

import { useEnterKey } from "@zoonk/ui/hooks/use-keyboard";
import { safeAsync } from "@zoonk/utils/error";
import { useState, useTransition } from "react";
import { useGoalSwitchPending } from "../shell/use-goal-switch";

/**
 * `action` resolves to false only for a failure to show: one that stops because the learner left
 * resolves true, so the screen they left never reports it when they come back.
 */
export function useSessionAction({
  action,
  enterKey = false,
  secondary,
}: {
  action: () => Promise<boolean>;
  enterKey?: boolean;
  secondary?: () => Promise<boolean>;
}) {
  const [isPending, startTransition] = useTransition();
  const [usingSecondary, setUsingSecondary] = useState(false);
  const [failed, setFailed] = useState(false);
  const switching = useGoalSwitchPending();

  const send = (choice: "primary" | "secondary") => {
    const selected = choice === "primary" ? action : secondary;

    if (!selected || isPending || switching) {
      return;
    }

    setUsingSecondary(choice === "secondary");
    setFailed(false);

    startTransition(async () => {
      const { data: ok } = await safeAsync(selected);
      setFailed(!ok);
    });
  };

  const run = () => send("primary");
  useEnterKey(run, { enabled: enterKey && !switching });

  return {
    failed,
    isPending,
    primaryPending: isPending && !usingSecondary,
    run,
    secondary: secondary && {
      isPending: isPending && usingSecondary,
      run: () => send("secondary"),
    },
  };
}
