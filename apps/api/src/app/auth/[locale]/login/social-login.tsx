"use client";

import {
  LoginSocial,
  LoginWithApple,
  LoginWithGoogle,
  LoginWithMicrosoft,
} from "@/components/login";
import { authClient } from "@zoonk/auth/client";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { reportFailure } from "@zoonk/utils/logger";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getCallbackHref } from "../../_utils/auth-redirect";
import { readPageRedirectTo } from "./page-url";

type Provider = "apple" | "google" | "microsoft";

export function SocialLogin({ hasMicrosoft }: { hasMicrosoft: boolean }) {
  const [opening, setOpening] = useState<Provider | null>(null);
  const t = useExtracted();

  const signIn = async (provider: Provider) => {
    setOpening(provider);

    const { error } = await authClient.signIn.social({
      callbackURL: getCallbackHref(readPageRedirectTo()),
      provider,
    });

    if (error) {
      reportFailure("Social login failed", { error, key: provider });
      setOpening(null);
      showErrorToast(t("We couldn’t log you in. Try again."));
    }
  };

  return (
    <LoginSocial>
      <LoginWithGoogle isLoading={opening === "google"} onClick={() => signIn("google")}>
        {t("Continue with Google")}
      </LoginWithGoogle>

      <LoginWithApple isLoading={opening === "apple"} onClick={() => signIn("apple")}>
        {t("Continue with Apple")}
      </LoginWithApple>

      {hasMicrosoft && (
        <LoginWithMicrosoft isLoading={opening === "microsoft"} onClick={() => signIn("microsoft")}>
          {t("Continue with Microsoft")}
        </LoginWithMicrosoft>
      )}
    </LoginSocial>
  );
}
