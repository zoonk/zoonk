"use client";

import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useEffect, useOptimistic, useSyncExternalStore, useTransition } from "react";

const goalSwitches = { listeners: new Set<() => void>(), pending: 0 };

function subscribeToGoalSwitches(listener: () => void): () => void {
  goalSwitches.listeners.add(listener);
  return () => goalSwitches.listeners.delete(listener);
}

function addGoalSwitch(change: 1 | -1) {
  goalSwitches.pending += change;

  for (const listener of goalSwitches.listeners) {
    listener();
  }
}

export function useGoalSwitchTransition() {
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!isPending) {
      return;
    }

    addGoalSwitch(1);
    return () => addGoalSwitch(-1);
  }, [isPending]);

  return [isPending, startTransition] as const;
}

/**
 * While a switch is on its way the page still shows the previous goal, so it dims: a tap on its
 * Continue would open that goal's session.
 */
export function useGoalSwitchPending(): boolean {
  return useSyncExternalStore(
    subscribeToGoalSwitches,
    () => goalSwitches.pending > 0,
    () => false,
  );
}

export function useGoalSwitch(
  activeGoalId: string | null,
  onSelect: (id: string) => Promise<boolean>,
) {
  const t = useExtracted("goalSwitcher");
  const switchFailed = t("We couldn't switch goals. Try again.");
  const [isPending, startTransition] = useGoalSwitchTransition();
  const [selectedId, setSelectedId] = useOptimistic(activeGoalId);

  const select = (goalId: string) => {
    if (goalId === selectedId) {
      return;
    }

    startTransition(async () => {
      setSelectedId(goalId);
      const { data: switched } = await safeAsync(() => untilNavigation(onSelect(goalId)));

      if (switched === LEFT) {
        return;
      }

      // Said in a toast: the menu has closed by then.
      if (!switched) {
        showErrorToast(switchFailed);
      }
    });
  };

  return { isPending, select, selectedId, startTransition };
}
