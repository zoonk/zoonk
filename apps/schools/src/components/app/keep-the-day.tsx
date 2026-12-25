"use client";

import { getDays } from "@/lib/school-clock";
import { keepApp, startWorker } from "@/offline/keep-app";
import { keepDay } from "@/offline/kept-day";
import {
  keepRooms,
  listWaitingRooms,
  loadPhoneRooms,
  sendWaitingRooms,
} from "@/offline/phone-rooms";
import { listWaitingClasses, loadWaitingRolls, sendWaitingRolls } from "@/offline/waiting-rolls";
import { listSheetClasses, loadWaitingSheets, sendWaitingSheets } from "@/offline/waiting-sheets";
import { runWhenIdle } from "@zoonk/learner-web/lib/run-when-idle";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { WhichIsRight } from "../attendance/which-is-right";

const TRY_AGAIN_MS = 20_000;

/**
 * Around every signed-in page: sends what a teacher did with no signal as soon as there is one, and keeps
 * today and tomorrow ready for the next time there isn't.
 */
export function KeepTheDay({ offlinePath }: { offlinePath: string }) {
  const t = useExtracted();

  const send = useEffectEvent(async () => {
    const unasked = await sendWaitingRooms();

    unasked.forEach((name) => {
      showErrorToast(t("What {name} answered couldn’t be saved.", { name }));
    });

    const unread = await sendWaitingSheets();

    new Set(unread.map(({ className }) => className)).forEach((name) => {
      showErrorToast(t("Some tests of {name} couldn’t be saved. Read them again.", { name }));
    });

    const refused = await sendWaitingRolls();

    refused.forEach((name) => {
      showErrorToast(t("{name}’s attendance couldn’t be saved. Take it again.", { name }));
    });
  });

  useEffect(() => {
    const start = async () => {
      const day = await keepDay();
      await loadWaitingRolls(day?.personIds ?? []);
      await loadPhoneRooms(day?.personIds ?? []);
      await loadWaitingSheets(day?.personIds ?? []);
      await send();
      await startWorker();
      await keepApp(offlinePath);

      const { meetings, schools } = day?.today ?? { meetings: [], schools: [] };
      const today = getDays({ now: Date.now(), schools });

      await keepRooms(
        meetings.flatMap(({ classId, classSubjectId, day: date, schoolId }) =>
          classSubjectId ? [{ classId, classSubjectId, day: today.get(schoolId) ?? date }] : [],
        ),
      );
    };

    const onReturn = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void send();
      }
    };

    const stopIdle = runWhenIdle(() => void start());

    const timer = setInterval(() => {
      if (
        [listWaitingClasses(), listWaitingRooms(), listSheetClasses()].some(
          ({ length }) => length > 0,
        )
      ) {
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
