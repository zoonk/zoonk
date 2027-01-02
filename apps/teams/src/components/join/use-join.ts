"use client";

import { getPathNext, getWaitingPath } from "@/lib/company-paths";
import { type Joined } from "@zoonk/core/teams/joining/ask-to-join";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

export function useJoin(next?: string) {
  const t = useExtracted();
  const router = useRouter();
  const locale = useAppLocale();
  const failed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  const join = (ask: () => Promise<Joined>) =>
    startTransition(async () => {
      const { data: joined } = await safeAsync(ask);

      if (joined?.status === "in" && next) {
        // They tried this page before, and the browser still holds it as it was from outside.
        const href = getPathNext(joined.address, next);
        globalThis.location.replace(getPathname({ href, locale }));
      } else if (joined?.status === "in") {
        router.push(getPathNext(joined.address, next));
      } else if (joined?.status === "waits") {
        router.push(getWaitingPath(joined.companyId));
      } else if (joined?.status === "workEmail") {
        showErrorToast(t("Log in with your {domain} email", { domain: joined.domain }));
      } else if (joined?.status === "ended") {
        showErrorToast(t("This link ended. Ask for a new one."));
      } else {
        failed();
      }
    });

  return { join, pending };
}
