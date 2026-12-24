"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const CHECK_EVERY_MS = 3000;

/** Reads the page again until the other phone is in, and then the page shows this person's own side. */
export function WaitForColleague() {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [router]);

  return null;
}
