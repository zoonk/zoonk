"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";

const CHECK_MS = 30_000;

/** While something is being written, the page looks again, so it shows up by itself. */
export function useLookAgain(isWriting: boolean, look?: () => void) {
  const router = useRouter();
  const lookAgain = useEffectEvent(() => (look ? look() : router.refresh()));

  useEffect(() => {
    if (!isWriting) {
      return;
    }

    const timer = setInterval(() => lookAgain(), CHECK_MS);
    return () => clearInterval(timer);
  }, [isWriting]);
}
