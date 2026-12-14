import { safeAsync } from "@zoonk/utils/error";
import { type TransitionStartFunction, useState } from "react";
import { type WaitingGoal } from "./goal-menu-row";

export type OverGoalLimit = { count: string; label: string; pauses: string };

export type WaitingStart = { pauseGoalId?: string; waitingGoalId: string };

type MakeRoomState = {
  failed: boolean;
  open: boolean;
  pausingId: string | null;
  waiting: WaitingGoal;
};

/** The switcher's transition runs the start, so the page under the sheet dims as for a goal switch. */
export function useMakeRoom(
  action: "pause" | "swap",
  {
    isStarting,
    onStartWaiting,
    startTransition,
  }: {
    isStarting: boolean;
    onStartWaiting: (start: WaitingStart) => Promise<boolean>;
    startTransition: TransitionStartFunction;
  },
) {
  const [state, setState] = useState<MakeRoomState | null>(null);

  const pause = (pauseGoalId: string) => {
    if (!state || isStarting) {
      return;
    }

    const { waiting } = state;
    setState({ failed: false, open: true, pausingId: pauseGoalId, waiting });

    startTransition(async () => {
      const { data: saved } = await safeAsync(() =>
        onStartWaiting({ pauseGoalId, waitingGoalId: waiting.id }),
      );

      setState((current) =>
        current?.waiting === waiting && current.pausingId === pauseGoalId && current.open
          ? { ...current, failed: !saved, open: !saved || action === "pause", pausingId: null }
          : current,
      );
    });
  };

  return {
    action,
    open: (waiting: WaitingGoal) =>
      setState({ failed: false, open: true, pausingId: null, waiting }),
    pause,
    setOpen: (open: boolean) => setState(state && { ...state, open }),
    state,
  };
}

export type MakeRoom = ReturnType<typeof useMakeRoom>;
