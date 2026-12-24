"use client";

import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useEffect } from "react";

/** Reads the page again when somebody comes back to it from the tab they connected their AI in. */
export function RefreshOnReturn() {
  const router = useRouter();

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    };

    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);

  return null;
}
