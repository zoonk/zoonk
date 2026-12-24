"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";

/** A press that leaves for Stripe's page, busy until that page is on screen. */
export function useOpenPage(open: () => Promise<string | null>) {
  const onFailed = useChangeSaveFailed();
  const { leave, leaving } = useLeavePage();
  const [pending, startTransition] = useTransition();

  const press = () =>
    startTransition(async () => {
      const { data: url } = await safeAsync(open);

      if (url) {
        leave(url);
      } else {
        onFailed();
      }
    });

  return { pending: pending || leaving, press };
}

/** A press that saves something, and says so when it couldn't. */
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
