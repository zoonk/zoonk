"use client";

import { EnterButton } from "@zoonk/ui/components/enter-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { leaveAccount } from "../lib/logout";

/** Logs this account out and goes straight to logging in with the other one. */
export function UseAnotherAccount({
  loginHref,
  onlyHere,
}: {
  loginHref: string;
  onlyHere?: boolean;
}) {
  const t = useExtracted("useAnotherAccount");
  const [pending, startTransition] = useTransition();

  return (
    <EnterButton
      busy={pending}
      className="grow lg:grow-0"
      onClick={() =>
        startTransition(async () => {
          const { data: left } = await safeAsync(() => leaveAccount({ onlyHere }));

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
