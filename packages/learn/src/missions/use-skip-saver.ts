"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";

export function useSkipSaver(onFailed: () => void) {
  const [pending, startTransition] = useTransition();

  return {
    pending,
    run: (save: () => Promise<boolean>, onSaved?: () => void) =>
      startTransition(async () => {
        const { data: saved } = await safeAsync(save);

        if (saved) {
          onSaved?.();
        } else {
          onFailed();
        }
      }),
  };
}
