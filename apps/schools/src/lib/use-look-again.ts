"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const CHECK_MS = 30_000;

/** While something is being written, the page looks again, so it shows up by itself. */
export function useLookAgain(isWriting: boolean) {
  const router = useRouter();

  useEffect(() => {
    if (!isWriting) {
      return;
    }

    const timer = setInterval(() => router.refresh(), CHECK_MS);
    return () => clearInterval(timer);
  }, [isWriting, router]);
}
