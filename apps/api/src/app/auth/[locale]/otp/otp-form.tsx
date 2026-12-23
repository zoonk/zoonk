"use client";

import { CodeEntryForm } from "@/components/code-entry-form";
import { useEmailCode } from "@zoonk/core/auth/hooks/use-email-code";
import { CODE_LENGTH } from "@zoonk/ui/components/code-input";
import { useExtracted } from "next-intl";
import { getCallbackHref, type getLoginHref } from "../../_utils/auth-redirect";
import { ChangeEmailLink } from "./change-email-link";

export function OTPForm({
  email,
  loginHref,
  redirectTo,
}: {
  email: string;
  loginHref: ReturnType<typeof getLoginHref>;
  redirectTo: string | null;
}) {
  const t = useExtracted();

  const entry = useEmailCode({
    codeLength: CODE_LENGTH,
    email,
    // A full load, not a client navigation: the router may still hold the callback as it rendered
    // before sign-in (no session), which sent the learner back to the email form on the first try.
    onSignedIn: () => globalThis.location.assign(getCallbackHref(redirectTo)),
  });

  return (
    <CodeEntryForm codeLength={CODE_LENGTH} entry={entry}>
      <ChangeEmailLink href={loginHref}>{t("Change email")}</ChangeEmailLink>
    </CodeEntryForm>
  );
}
