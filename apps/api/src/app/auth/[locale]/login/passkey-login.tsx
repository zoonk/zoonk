"use client";

import { LoginWithProvider } from "@/components/login";
import { LAST_LOGIN_COOKIE, type LoginMethod } from "@zoonk/auth/last-login";
import { type PasskeySignIn } from "@zoonk/auth/passkeys/passkey-sign-in";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { KeyRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { getCallbackHref } from "../../_utils/auth-redirect";
import { LastUsed } from "./last-used";
import { readPageRedirectTo } from "./page-url";

async function signIn({ autofill }: { autofill: boolean }): Promise<PasskeySignIn> {
  const { data, error } = await safeAsync(async () => {
    const { signInWithPasskey } = await import("@zoonk/auth/passkeys/passkey-sign-in");
    return signInWithPasskey({ autofill });
  });

  if (error) {
    reportFailure("Passkey login failed", { error });
  }

  return data ?? "unavailable";
}

/** "Last used" would point back at the way in that just failed. */
function forgetPasskeyLogin() {
  const { dataset } = document.documentElement;

  if (dataset.lastLogin === ("passkey" satisfies LoginMethod)) {
    dataset.lastLogin = "";
    // A browser too old for it marks the passkey again on the next visit.
    void safeAsync(() => cookieStore.delete(LAST_LOGIN_COOKIE));
  }
}

function openApp() {
  globalThis.location.assign(getCallbackHref(readPageRedirectTo()));
}

/**
 * Someone with a passkey on this device finds it among the email field's suggestions. The button is
 * for one elsewhere, such as on their phone or a security key, or a browser that suggests none. It
 * says "Log in", since a passkey can't create an account as Google, Apple and an email do.
 */
export function PasskeyLogin() {
  const t = useExtracted();
  const [isPending, setIsPending] = useState(false);

  const offerInSuggestions = async (): Promise<void> => {
    const result = await signIn({ autofill: true });

    if (result === "signedIn") {
      openApp();
    } else if (result === "failed" || result === "gone") {
      tellFailure(result);
      await offerInSuggestions();
    }
  };

  const tellFailure = (failure: "failed" | "gone") => {
    if (failure === "gone") {
      forgetPasskeyLogin();
    }

    showErrorToast(
      failure === "gone"
        ? t("That passkey was deleted. Log in another way.")
        : t("We couldn’t log you in. Try again."),
    );
  };

  const press = async () => {
    setIsPending(true);
    const result = await signIn({ autofill: false });

    if (result === "signedIn") {
      openApp();
      return;
    }

    setIsPending(false);

    if (result === "refused") {
      showErrorToast(t("This device can’t use passkeys right now. Log in another way."));
    } else if (result !== "cancelled") {
      tellFailure(result === "gone" ? result : "failed");
    }

    // The prompt it opened took the suggestions' place.
    await offerInSuggestions();
  };

  const offerOnce = useEffectEvent(offerInSuggestions);

  useEffect(() => {
    void offerOnce();
  }, []);

  return (
    <div className="hidden in-data-passkeys:block">
      <LastUsed method="passkey">
        <LoginWithProvider icon={KeyRoundIcon} isLoading={isPending} onClick={press}>
          {t("Log in with passkey")}
        </LoginWithProvider>
      </LastUsed>
    </div>
  );
}
