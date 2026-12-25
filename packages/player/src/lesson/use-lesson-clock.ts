"use client";

import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useEffect } from "react";
import { type LessonClock, moveClock, settleClock, startClock } from "./_utils/lesson-clock";
import { type LessonPlayerAdapters } from "./lesson-player-types";
import { usePageLifecycle } from "./use-page-lifecycle";

/** Counts one player's lesson time, and sends the server each change. */
function createLessonClock() {
  let clock: LessonClock | null = null;
  let open = false;
  const sending = new Set<Promise<void>>();

  function runClock(
    adapters: LessonPlayerAdapters,
    run: { clockId: string | null; runId: string },
  ) {
    clock = startClock(run);

    if (!open || document.visibilityState === "hidden") {
      move(adapters, "paused");
    }
  }

  function move(adapters: LessonPlayerAdapters, state: LessonClock["transition"]["state"]) {
    const next = moveClock(clock, state);
    const send = adapters.updateLessonClock;

    if (!next || !send) {
      return;
    }

    clock = next;
    const sent = next.transition;

    const delivery = send(sent)
      .catch(() => null)
      .then(async (outcome) => {
        // The server dropped this clock, so running counts only once Start gives a new one.
        const restarts =
          outcome?.status === "ignored" && sent.state === "running" && clock?.transition === sent;

        const run = restarts
          ? await adapters.startLesson({ runId: sent.runId }).catch(() => null)
          : null;

        if (run?.reason === "started" && clock?.transition.clockId === sent.clockId) {
          runClock(adapters, run);
          return;
        }

        clock = settleClock({ clock, delivered: outcome !== null && !restarts, sent });
      });

    sending.add(delivery);
    void delivery.finally(() => sending.delete(delivery));
  }

  /** Sends the latest change again under its sequence when it didn't get through. */
  function resend(adapters: LessonPlayerAdapters) {
    const state = clock?.transition.state;

    if (state) {
      move(adapters, state);
    }
  }

  /** Sends again a change that didn't get through, then settles once none is on its way, a restart's included. */
  async function flush(adapters: LessonPlayerAdapters) {
    resend(adapters);

    while (sending.size > 0) {
      // oxlint-disable-next-line no-await-in-loop -- A change can start while the earlier ones land.
      await Promise.allSettled(sending);
    }
  }

  function close() {
    clock = null;
  }

  function setOpen(isOpen: boolean) {
    open = isOpen;
  }

  return { close, flush, move, resend, runClock, setOpen };
}

/** The lesson's time counts only while the learner has the player in front of them. */
export function useLessonClock(adapters: LessonPlayerAdapters) {
  const clock = useFirstValue(createLessonClock);

  useEffect(() => {
    clock.setOpen(true);

    if (document.visibilityState === "visible") {
      clock.move(adapters, "running");
    }

    return () => {
      clock.setOpen(false);
    };
  }, [adapters, clock]);

  usePageLifecycle({
    onAway: () => clock.move(adapters, "paused"),
    onBack: () => clock.move(adapters, "running"),
    onLeave: () => clock.move(adapters, "paused"),
  });

  return {
    closeClock: clock.close,
    flushClock: () => clock.flush(adapters),
    resendClock: () => clock.resend(adapters),
    runClock: (run: Parameters<typeof clock.runClock>[1]) => clock.runClock(adapters, run),
  };
}
