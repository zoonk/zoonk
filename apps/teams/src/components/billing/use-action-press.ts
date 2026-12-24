"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { safeAsync } from "@zoonk/utils/error";
import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";

type Saved = { status: "failed" | "saved" };

/** `open` leaves for another site from inside its action, so it answers only when there's nowhere to go. */
export function useOpenPage(open: () => Promise<Saved>) {
  const onFailed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  const press = () =>
    startTransition(async () => {
      const { data, error } = await safeAsync(open);
      unstable_rethrow(error);

      if (data?.status !== "saved") {
        onFailed();
      }
    });

  return { pending, press };
}

export function useSave() {
  const onFailed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  const save = (send: () => Promise<Saved>, onSaved?: () => void) =>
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
