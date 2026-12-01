"use client";

import { useRouter } from "@/i18n/navigation";
import { useEffect } from "react";

/**
 * Reads the page again once its day ends, as the iOS and Android apps do. The wait is measured on the
 * server's clock (`readAt`), so a browser clock that runs fast never reads again before the day changes.
 */
export function ReadAgainAtDayEnd({ dayEndsAt, readAt }: { dayEndsAt: number; readAt: number }) {
  const router = useRouter();

  useEffect(() => {
    const wait = dayEndsAt - readAt;

    if (wait <= 0) {
      return;
    }

    const timer = setTimeout(() => router.refresh(), wait);
    return () => clearTimeout(timer);
  }, [dayEndsAt, readAt, router]);

  return null;
}
