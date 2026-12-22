"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const CHECK_MS = 4000;

/** Brings the pages in as they're read. */
export function ReadingRefresh() {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), CHECK_MS);
    return () => clearInterval(timer);
  }, [router]);

  return null;
}
