"use client";

import { AuthStatus } from "@/components/auth-form";
import { addPasskey } from "@zoonk/auth/passkeys/passkey-client";
import { Button } from "@zoonk/ui/components/button";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getCallbackHref } from "../../_utils/auth-redirect";

export function CreatePasskey({ redirectTo }: { redirectTo: string | null }) {
  const t = useExtracted();
  const [status, setStatus] = useState<"failed" | "idle" | "pending">("idle");

  const openApp = () => globalThis.location.assign(getCallbackHref(redirectTo));

  const create = async () => {
    setStatus("pending");
    const { data: added, error } = await safeAsync(addPasskey);

    if (added?.status === "cancelled") {
      setStatus("idle");
    } else if (!added || added.status === "failed") {
      reportFailure("Passkey setup failed", { error });
      setStatus("failed");
    } else {
      // Added, or this login is too old to add one: settings can, any time.
      openApp();
    }
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <EnterButton busy={status === "pending"} className="w-full" onClick={create} type="button">
        {t("Create passkey")}
      </EnterButton>
      <Button className="w-full" onClick={openApp} size="lg" type="button" variant="ghost">
        {t("Skip")}
      </Button>
      <AuthStatus className="mt-0 text-center">
        {status === "failed" && t("That didn’t work. Try again.")}
      </AuthStatus>
    </div>
  );
}
