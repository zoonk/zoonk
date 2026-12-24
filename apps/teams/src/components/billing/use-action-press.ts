"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { safeAsync } from "@zoonk/utils/error";
import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";

/** `open` leaves for another site from inside its action, so it answers only when it couldn't. */
export function useOpenPage(open: () => Promise<void>) {
  const onFailed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  const press = () =>
    startTransition(async () => {
      const { error } = await safeAsync(open);
      unstable_rethrow(error);
      onFailed();
    });

  return { pending, press };
}

export function useSave() {
  const onFailed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  const save = (send: () => Promise<{ status: "failed" | "saved" }>, onSaved?: () => void) =>
    startTransition(async () => {
      const { data } = await safeAsync(send);

      if (data?.status === "saved") {
        onSaved?.();
      } else {
        onFailed();
      }
    });

  return { pending, save };
}
