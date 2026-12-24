"use client";

import { keepApp, startWorker } from "@/offline/keep-app";
import { keepDay } from "@/offline/kept-day";
import { listWaitingClasses, loadWaitingRolls, sendWaitingRolls } from "@/offline/waiting-rolls";
import { runWhenIdle } from "@zoonk/learner-web/lib/run-when-idle";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { WhichIsRight } from "../attendance/which-is-right";

const TRY_AGAIN_MS = 20_000;

/**
 * Around every signed-in page: sends what a teacher did with no signal as soon as there is one, and keeps
 * today ready for the next time there isn't.
 */
export function KeepTheDay({ offlinePath }: { offlinePath: string }) {
  const t = useExtracted();

  const send = useEffectEvent(async () => {
    const refused = await sendWaitingRolls();

    refused.forEach((name) => {
      showErrorToast(t("{name}’s attendance couldn’t be saved. Take it again.", { name }));
    });
  });

  useEffect(() => {
    const start = async () => {
      const day = await keepDay();
      await loadWaitingRolls(day?.personIds ?? []);
      await send();
      await startWorker();
      await keepApp(offlinePath);
    };

    const onReturn = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void send();
      }
    };

    const stopIdle = runWhenIdle(() => void start());

    const timer = setInterval(() => {
      if (listWaitingClasses().length > 0) {
        void send();
      }
    }, TRY_AGAIN_MS);

    globalThis.addEventListener("online", onReturn);
    document.addEventListener("visibilitychange", onReturn);

    return () => {
      stopIdle();
      clearInterval(timer);
      globalThis.removeEventListener("online", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [offlinePath]);

  return <WhichIsRight />;
}
