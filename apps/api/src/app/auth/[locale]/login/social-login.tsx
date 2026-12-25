"use client";

import { LoginSocial, LoginWithApple, LoginWithGoogle } from "@/components/login";
import { authClient } from "@zoonk/auth/client";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { reportFailure } from "@zoonk/utils/logger";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getCallbackHref } from "../../_utils/auth-redirect";
import { readPageRedirectTo } from "./page-url";

export function SocialLogin() {
  const [state, setState] = useState<"google" | "apple" | null>(null);
  const t = useExtracted();

  const signIn = async (provider: "google" | "apple") => {
    setState(provider);

    const { error } = await authClient.signIn.social({
      callbackURL: getCallbackHref(readPageRedirectTo()),
      provider,
    });

    if (error) {
      reportFailure("Social login failed", { error, key: provider });
      setState(null);
      showErrorToast(t("We couldn’t log you in. Try again."));
    }
  };

  return (
    <LoginSocial>
      <LoginWithGoogle isLoading={state === "google"} onClick={() => signIn("google")}>
        {t("Continue with Google")}
      </LoginWithGoogle>

      <LoginWithApple isLoading={state === "apple"} onClick={() => signIn("apple")}>
        {t("Continue with Apple")}
      </LoginWithApple>
    </LoginSocial>
  );
}
