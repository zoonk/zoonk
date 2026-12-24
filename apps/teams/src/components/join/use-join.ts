"use client";

import { FIRST_PATH, WAITING_PATH, getCompanyPath } from "@/lib/company-paths";
import { type Joined } from "@zoonk/core/teams/joining/ask-to-join";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** Asks to join and goes where that leads: their first lesson, or to the page that says what they wait for. */
export function useJoin() {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  const join = (ask: () => Promise<Joined>) =>
    startTransition(async () => {
      const { data: joined } = await safeAsync(ask);

      if (joined?.status === "in") {
        router.push(getCompanyPath(joined.address, FIRST_PATH));
      } else if (joined?.status === "waits") {
        router.push(WAITING_PATH);
      } else if (joined?.status === "ended") {
        showErrorToast(t("This link ended. Ask for a new one."));
      } else {
        failed();
      }
    });

  return { join, pending };
}
