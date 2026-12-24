"use client";

import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { leaveAccount } from "../lib/logout";

/** Logs this account out and goes where the other one starts, such as the login. */
export function UseAnotherAccount({ nextHref }: { nextHref: string }) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      busy={pending}
      onClick={() =>
        startTransition(async () => {
          const { data: left } = await safeAsync(leaveAccount);

          if (!left) {
            showErrorToast(t("Couldn’t log you out. Try again."));
            return;
          }

          globalThis.location.assign(nextHref);
        })
      }
      size="lg"
      variant="outline"
    >
      {t("Use another account")}
    </Button>
  );
}
