"use client";

import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useEffect, useEffectEvent } from "react";
import { isRollingCap, useOpeningDay } from "../_components/comes-back-words";
import { getLessonAllowance } from "./today-cap";

function getReturnsAt(today: Pick<GoalTodayView, "allowance">): string | null {
  const limit = getLessonAllowance(today)?.limit;
  return limit && isRollingCap(limit) ? limit.availableAt : null;
}

/** Runs `read` now on a visible page, or once the learner comes back to a hidden one. */
function readWhenSeen(read: () => void): (() => void) | undefined {
  if (!document.hidden) {
    read();
    return undefined;
  }

  const onVisible = () => {
    if (!document.hidden) {
      document.removeEventListener("visibilitychange", onVisible);
      read();
    }
  };

  document.addEventListener("visibilitychange", onVisible);
  return () => document.removeEventListener("visibilitychange", onVisible);
}

/**
 * At the cap, Today reads itself again once when the next free lesson comes back, so the limit's
 * row, the lesson's lock and Continue change together instead of waiting for a reload.
 */
export function useRereadWhenLessonsReturn({
  reread,
  today,
}: {
  reread: () => void;
  today: Pick<GoalTodayView, "allowance" | "dayEndsAt">;
}) {
  const returnsAt = getReturnsAt(today);
  const returned = useOpeningDay(returnsAt) === "open";
  const readAgain = useEffectEvent(reread);
  const { dayEndsAt } = today;

  useEffect(() => {
    if (!dayEndsAt) {
      return;
    }

    const timer = setTimeout(readAgain, Math.max(0, dayEndsAt + MS_PER_SECOND - Date.now()));
    return () => clearTimeout(timer);
  }, [dayEndsAt]);

  useEffect(() => {
    // Another tab may have updated the shared cookie before this one became visible.
    let zone = getLocalTimeZone();

    const onVisible = () => {
      if (document.hidden) {
        return;
      }

      const current = getLocalTimeZone();

      if (current !== zone) {
        zone = current;
        readAgain();
      }
    };

    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // Once per moment: a read that still names the same moment doesn't ask again.
  useEffect(() => {
    if (!returnsAt || !returned) {
      return;
    }

    return readWhenSeen(readAgain);
  }, [returned, returnsAt]);
}
