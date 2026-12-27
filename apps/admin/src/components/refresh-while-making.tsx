"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const REFRESH_MS = 3000;

/** Draws nothing: rows change by themselves while their pages are being made. */
export function RefreshWhileMaking() {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, REFRESH_MS);

    return () => clearInterval(timer);
  }, [router]);

  return null;
}
