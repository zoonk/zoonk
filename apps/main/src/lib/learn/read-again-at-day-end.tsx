"use client";

import { useRouter } from "@/i18n/navigation";
import { useEffect, useRef } from "react";
import { getDayEndWait } from "./day-end-wait";

/** Reads the page again once its day ends, as the iOS and Android apps do. */
export function ReadAgainAtDayEnd({ dayEndsAt, readAt }: { dayEndsAt: number; readAt: number }) {
  const router = useRouter();
  const readAfter = useRef<number | null>(null);

  useEffect(() => {
    const wait = getDayEndWait({
      dayEndsAt,
      now: Date.now(),
      readAfterEnd: readAfter.current === dayEndsAt,
      readAt,
    });

    if (wait === null) {
      return;
    }

    const timer = setTimeout(() => {
      readAfter.current = dayEndsAt;
      router.refresh();
    }, wait);

    return () => clearTimeout(timer);
  }, [dayEndsAt, readAt, router]);

  return null;
}
