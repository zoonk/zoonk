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
}: {
  action: () => Promise<boolean>;
  enterKey?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const switching = useGoalSwitchPending();

  const run = () => {
    if (isPending || switching) {
      return;
    }

    setFailed(false);

    startTransition(async () => {
      const { data: ok } = await safeAsync(action);
      setFailed(!ok);
    });
  };

  useEnterKey(run, { enabled: enterKey && !switching });

  return { failed, isPending, run };
}
