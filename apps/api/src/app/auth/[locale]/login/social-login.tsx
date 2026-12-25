"use client";

import { LoginSocial, LoginWithProvider } from "@/components/login";
import { authClient } from "@zoonk/auth/client";
import { AppleBrandIcon, GoogleBrandIcon } from "@zoonk/ui/components/brand-icons";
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
      <LoginWithProvider
        icon={GoogleBrandIcon}
        isLoading={state === "google"}
        onClick={() => signIn("google")}
      >
        {t("Continue with Google")}
      </LoginWithProvider>

      <LoginWithProvider
        icon={AppleBrandIcon}
        isLoading={state === "apple"}
        onClick={() => signIn("apple")}
      >
        {t("Continue with Apple")}
      </LoginWithProvider>
    </LoginSocial>
  );
}
