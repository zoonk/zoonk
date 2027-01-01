"use client";

import { AuthField, AuthForm, AuthStatus, AuthSubmit } from "@/components/auth-form";
import { LoginEmailInput, LoginEmailLabel } from "@/components/login";
import { EnterLink } from "@zoonk/ui/components/enter-button";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { parseFormField } from "@zoonk/utils/form";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useState } from "react";
import { type VerificationOTPState, sendVerificationOTPAction } from "./actions";
import { LastUsed } from "./last-used";
import { readPageRedirectTo } from "./page-url";

const emailErrorId = "login-email-error";
const initialEmailLoginState: VerificationOTPState = { status: "idle" };

export function EmailLoginForm({ locale }: { locale: SupportedLocale }) {
  const t = useExtracted();

  const [state, formAction] = useActionState(
    async (previous: VerificationOTPState, formData: FormData) => {
      formData.set("redirectTo", readPageRedirectTo() ?? "");

      const result = await untilNavigation(sendVerificationOTPAction(previous, formData)).catch(
        (error: unknown): VerificationOTPState => {
          unstable_rethrow(error);
          return { email: parseFormField(formData, "email") ?? "", status: "error" };
        },
      );

      return result === LEFT ? initialEmailLoginState : result;
    },
    initialEmailLoginState,
  );

  const mounted = useIsMounted();
  const [email, setEmail] = useState(state.email ?? "");
  const hasError = state.status !== "idle";

  const errorMessage = {
    disposableEmail: t("Temporary emails don’t work. Use another."),
    error: t("We couldn’t send a code. Try again."),
    idle: "",
    invalidEmail: t("Enter a valid email address."),
    rateLimited: t("Too many tries. Try again in a minute."),
  }[state.status];

  if (state.newLoginUrl) {
    return (
      <>
        <AuthStatus className="text-center">{t("Logging in took too long. Try again.")}</AuthStatus>
        <EnterLink className="w-full" href={state.newLoginUrl} link={DocumentLink}>
          {t("Try again")}
        </EnterLink>
      </>
    );
  }

  return (
    // The server checks the address and says what's wrong in the form's own line, in the app's
    // language; the browser's bubble would cover Continue.
    <AuthForm action={formAction} noValidate>
      <input name="locale" type="hidden" value={locale} />

      <AuthField>
        <LoginEmailLabel>{t("Email")}</LoginEmailLabel>
        <LastUsed method="email-otp">
          <LoginEmailInput
            aria-describedby={hasError ? emailErrorId : undefined}
            aria-invalid={hasError}
            onChange={(event) => setEmail(event.currentTarget.value)}
            placeholder={t({
              description:
                'An example email address in an empty email field. Localize "you" and keep example.com.',
              message: "you@example.com",
            })}
            value={email}
          />
        </LastUsed>
      </AuthField>

      <AuthSubmit disabled={mounted && !email.trim()}>{t("Continue")}</AuthSubmit>
      <AuthStatus id={emailErrorId}>{errorMessage}</AuthStatus>
    </AuthForm>
  );
}
