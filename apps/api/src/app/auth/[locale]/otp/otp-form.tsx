"use client";

import { AuthForm, AuthStatus, AuthSubmit } from "@/components/auth-form";
import { OTPActions, OTPLinks, OTP_LINK_CLASS } from "@/components/otp";
import {
  type EmailCodeSending,
  type EmailCodeStatus,
  useEmailCode,
} from "@zoonk/core/auth/hooks/use-email-code";
import { BusyContent, Button } from "@zoonk/ui/components/button";
import { CODE_LENGTH, CodeInput } from "@zoonk/ui/components/code-input";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { getCallbackHref, type getLoginHref } from "../../_utils/auth-redirect";
import { ChangeEmailLink } from "./change-email-link";

const CODE_STATUS_ID = "code-status";

/**
 * One line holds what the code's check or a new code's request answered, whichever came last: a
 * check clears the request's answer, and a new code clears the check's.
 */
function CodeStatus({
  resendStatus,
  status,
}: {
  resendStatus: EmailCodeSending;
  status: EmailCodeStatus;
}) {
  const t = useExtracted();

  const resendMessages: Partial<Record<EmailCodeSending, string>> = {
    failed: t("We couldn’t send a new code. Try again."),
    rateLimited: t("Wait a minute, then ask for a new code."),
    sent: t("We emailed you again."),
  };

  const codeMessages: Partial<Record<EmailCodeStatus, string>> = {
    disposableEmail: t("Temporary emails don’t work. Use another."),
    error: t("Something went wrong. Try again in a moment."),
    expired: t("This code expired."),
    rateLimited: t("Too many tries. Try again in a minute."),
    tooManyAttempts: t("Too many wrong tries."),
    wrongCode: t("That code isn’t right. Try again."),
  };

  const resendMessage = resendMessages[resendStatus];

  return (
    <AuthStatus id={CODE_STATUS_ID} tone={resendStatus === "sent" ? "quiet" : "error"}>
      {resendMessage ?? codeMessages[status]}
    </AuthStatus>
  );
}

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
  const formRef = useRef<HTMLFormElement>(null);

  const {
    canSend,
    canSubmit,
    codeRound,
    handleSubmit,
    isChecking,
    isCodeGone,
    isInvalid,
    isSending,
    sendNewCode,
    sending,
    setCode,
    status,
  } = useEmailCode({
    codeLength: CODE_LENGTH,
    email,
    // A full load, not a client navigation: the router may still hold the callback as it rendered
    // before sign-in (no session), which sent the learner back to the email form on the first try.
    onSignedIn: () => globalThis.location.assign(getCallbackHref(redirectTo)),
  });

  return (
    <AuthForm onSubmit={handleSubmit} ref={formRef}>
      <CodeInput
        aria-describedby={CODE_STATUS_ID}
        aria-label={t("Code from the email")}
        autoFocus
        disabled={isCodeGone}
        invalid={isInvalid}
        key={codeRound}
        onChange={setCode}
        onComplete={() => formRef.current?.requestSubmit()}
      />

      <OTPActions>
        {isCodeGone ? (
          // The code box turns off with the code, so focus moves on to what the learner does next.
          <Button
            aria-describedby={CODE_STATUS_ID}
            autoFocus
            busy={isSending}
            className="w-full"
            icon={<SendIcon aria-hidden="true" />}
            onClick={sendNewCode}
            size="lg"
            type="button"
          >
            {t("Send a new code")}
          </Button>
        ) : (
          <AuthSubmit disabled={!canSubmit} isLoading={isChecking}>
            {t("Continue")}
          </AuthSubmit>
        )}
      </OTPActions>

      <CodeStatus resendStatus={sending} status={status} />
      <OTPLinks>
        {!isCodeGone && (
          <button
            aria-busy={isSending || undefined}
            aria-disabled={!canSend || undefined}
            className={OTP_LINK_CLASS}
            onClick={canSend ? sendNewCode : undefined}
            type="button"
          >
            <BusyContent>{t("Send again")}</BusyContent>
          </button>
        )}

        <ChangeEmailLink href={loginHref}>{t("Change email")}</ChangeEmailLink>
      </OTPLinks>
    </AuthForm>
  );
}
