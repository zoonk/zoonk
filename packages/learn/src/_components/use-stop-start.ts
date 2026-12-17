"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useState, useTransition } from "react";

/** A row's press that starts its stop: busy until it opens, failed when it didn't. */
export function useStopStart(start: () => Promise<boolean>) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const open = () => {
    setFailed(false);

    startTransition(async () => {
      const { data: opened } = await safeAsync(start);
      setFailed(!opened);
    });
  };

  return { failed, open, pending };
}
