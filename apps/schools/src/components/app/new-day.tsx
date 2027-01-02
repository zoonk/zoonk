"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const LOOK_MS = 60_000;

/** Reads a page again on a new day, since one left open overnight still says who was at school yesterday. */
export function NewDay() {
  const router = useRouter();

  useEffect(() => {
    let shown = new Date().toDateString();

    const look = () => {
      const today = new Date().toDateString();

      // With no signal it waits: a page that can't be read again would be replaced by one that says so.
      if (today !== shown && document.visibilityState === "visible" && navigator.onLine) {
        shown = today;
        router.refresh();
      }
    };

    const timer = setInterval(look, LOOK_MS);
    document.addEventListener("visibilitychange", look);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [router]);

  return null;
}
