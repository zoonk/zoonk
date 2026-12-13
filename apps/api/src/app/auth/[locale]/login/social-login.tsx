"use client";

import { LoginSocial, LoginWithApple, LoginWithGoogle } from "@/components/login";
import { authClient } from "@zoonk/auth/client";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { reportFailure } from "@zoonk/utils/logger";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getCallbackHref } from "../../_utils/auth-redirect";
import { readPageRedirectTo } from "./page-url";

type SocialState = "initial" | "loadingGoogle" | "loadingApple";

function getLoadingState(provider: "google" | "apple"): SocialState {
  return provider === "google" ? "loadingGoogle" : "loadingApple";
}

export function SocialLogin() {
  const [state, setState] = useState<SocialState>("initial");
  const t = useExtracted();

  const signIn = async (provider: "google" | "apple") => {
    setState(getLoadingState(provider));

    const { error } = await authClient.signIn.social({
      callbackURL: getCallbackHref(readPageRedirectTo()),
      provider,
    });

    if (error) {
      reportFailure("Social login failed", { error, key: provider });
      setState("initial");
      showErrorToast(t("We couldn't log you in. Try again."));
    }
  };

  return (
    <LoginSocial>
      <LoginWithGoogle isLoading={state === "loadingGoogle"} onClick={() => signIn("google")}>
        {t("Continue with Google")}
      </LoginWithGoogle>

      <LoginWithApple isLoading={state === "loadingApple"} onClick={() => signIn("apple")}>
        {t("Continue with Apple")}
      </LoginWithApple>
    </LoginSocial>
  );
}
