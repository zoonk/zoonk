"use client";

import { AuthBar } from "@/components/auth-bar";
import { addPasskey } from "@zoonk/auth/passkeys/passkey-client";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { InputError } from "@zoonk/ui/components/input";
import { QuietAction } from "@zoonk/ui/components/quiet-action";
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

    // An earlier try may have saved it and lost the connection before saying so.
    if (added === "added" || added === "alreadyAdded") {
      openApp();
    } else if (added === "cancelled") {
      setStatus("idle");
    } else {
      reportFailure("Passkey setup failed", { error, key: added ?? undefined });
      setStatus("failed");
    }
  };

  return (
    <AuthBar
      note={
        status === "failed" && (
          <InputError role="alert">
            {t("That didn’t work. Try again, or add one later in your settings.")}
          </InputError>
        )
      }
    >
      <QuietAction onClick={openApp} type="button">
        {t("Skip")}
      </QuietAction>
      <EnterButton busy={status === "pending"} onClick={create} size="xl" type="button">
        {t("Create passkey")}
      </EnterButton>
    </AuthBar>
  );
}
