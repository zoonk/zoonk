"use client";

import { type EnterStatus } from "@/lib/enter/enter-requests";
import { clearDevice } from "@/lib/leave-device";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { announceAuthChange } from "@zoonk/learner-web/lib/auth/auth-change";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";

/** Why a child isn't in yet. */
export type EnterProblem = Exclude<EnterStatus, "ready"> | "failed";

/**
 * Sends a child's way in. Once it's right the page is replaced, not left, so Back never opens this one's
 * sign-in or the last child's pages.
 */
export function useEnter({ onStatus }: { onStatus: (problem: EnterProblem) => void }) {
  const locale = useAppLocale();
  const [isEntering, startTransition] = useTransition();

  function enter(send: () => Promise<{ status: EnterStatus } | null>) {
    startTransition(async () => {
      const { data: answer } = await safeAsync(send);
      const status = answer?.status ?? "failed";

      if (status !== "ready") {
        onStatus(status);
        return;
      }

      clearDevice();
      announceAuthChange();
      location.replace(getPathname({ href: "/today", locale }));

      // Stays busy until the page is gone, so nobody taps twice.
      const { promise: isGone } = Promise.withResolvers<never>();
      await isGone;
    });
  }

  return { enter, isEntering };
}
