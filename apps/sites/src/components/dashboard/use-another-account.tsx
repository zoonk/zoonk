"use client";

import { leaveAccount } from "@zoonk/learner-web/lib/logout";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** Logs this account out and goes straight to logging in with the other one. */
export function UseAnotherAccount({ loginHref }: { loginHref: string }) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  return (
    <EnterButton
      busy={pending}
      className="grow lg:grow-0"
      onClick={() =>
        startTransition(async () => {
          const { data: left } = await safeAsync(leaveAccount);

          if (!left) {
            showErrorToast(t("Couldn’t log you out. Try again."));
            return;
          }

          globalThis.location.assign(loginHref);
        })
      }
      size="lg"
      type="button"
    >
      {t("Use another account")}
    </EnterButton>
  );
}
