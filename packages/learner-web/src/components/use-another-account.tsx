"use client";

import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { leaveAccount } from "../lib/logout";

/** Logs this account out and goes straight to logging in with the other one. */
export function UseAnotherAccount({
  className,
  loginHref,
  onlyHere,
  variant = "outline",
}: Pick<React.ComponentProps<typeof Button>, "className" | "variant"> & {
  loginHref: string;
  onlyHere?: boolean;
}) {
  const t = useExtracted("useAnotherAccount");
  const [pending, startTransition] = useTransition();

  return (
    <Button
      busy={pending}
      className={className}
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
      variant={variant}
    >
      {t("Use another account")}
    </Button>
  );
}
