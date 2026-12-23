"use client";

import { CodeEntryForm } from "@/components/code-entry-form";
import { useCodeEntry } from "@zoonk/core/auth/hooks/use-email-code";
import { CLAIM_CODE_LENGTH } from "@zoonk/core/brands/pages/claim-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { getCallbackHref } from "../../_utils/auth-redirect";
import { ChangeEmailLink } from "../otp/change-email-link";
import { enterClaimCodeAction, resendClaimCodeAction } from "./actions";

export function ClaimCodeForm({
  backHref,
  id,
  redirectTo,
}: {
  /** The company's page, as they had filled it in. */
  backHref: ComponentProps<typeof ChangeEmailLink>["href"];
  id: string;
  redirectTo: string | null;
}) {
  const t = useExtracted();

  const entry = useCodeEntry({
    codeLength: CLAIM_CODE_LENGTH,
    onSignedIn: () => globalThis.location.assign(getCallbackHref(redirectTo)),
    send: async () => {
      const { data } = await safeAsync(() => resendClaimCodeAction(id));
      return data ?? "failed";
    },
    signIn: async (code) => {
      const { data } = await safeAsync(() => enterClaimCodeAction({ code, id }));
      return data ?? "error";
    },
  });

  return (
    <CodeEntryForm
      codeLength={CLAIM_CODE_LENGTH}
      entry={entry}
      words={{
        checking: {
          tooManyAttempts: t({
            description:
              "When the code someone typed isn't the one we emailed. It can't be tried again, and the button under this sends a new one.",
            message: "That code isn’t right.",
          }),
        },
        sending: {
          rateLimited: t({
            description:
              "When too many codes were emailed to people at one company, so no more go out for now.",
            message: "We can’t send more codes for now. Go back and show it another way.",
          }),
        },
      }}
    >
      <ChangeEmailLink href={backHref}>{t("Change email")}</ChangeEmailLink>
    </CodeEntryForm>
  );
}
