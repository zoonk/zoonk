"use client";

import { Button } from "@zoonk/ui/components/button";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { leaveAccount } from "../lib/logout";

/** Logs this account out and goes straight to logging in with the other one. */
export function UseAnotherAccount({
  isQuiet = false,
  loginHref,
  onlyHere,
}: {
  /** Beside words that say who's logged in, on a screen with a main action of its own. */
  isQuiet?: boolean;
  loginHref: string;
  onlyHere?: boolean;
}) {
  const t = useExtracted("useAnotherAccount");
  const [pending, startTransition] = useTransition();

  const leave = () =>
    startTransition(async () => {
      const { data: left } = await safeAsync(() => leaveAccount({ onlyHere }));

      if (!left) {
        showErrorToast(t("Couldn’t log you out. Try again."));
        return;
      }

      globalThis.location.assign(loginHref);
    });

  const words = t("Use another account");

  return isQuiet ? (
    <Button busy={pending} onClick={leave} size="lg" type="button" variant="outline">
      {words}
    </Button>
  ) : (
    <EnterButton busy={pending} className="grow lg:grow-0" onClick={leave} size="lg" type="button">
      {words}
    </EnterButton>
  );
}
