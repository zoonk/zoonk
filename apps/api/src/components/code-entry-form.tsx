"use client";

import { AuthForm, AuthStatus, AuthSubmit } from "@/components/auth-form";
import { OTPActions, OTPLinks, OTP_LINK_CLASS } from "@/components/otp";
import {
  type EmailCodeSending,
  type EmailCodeStatus,
  type useCodeEntry,
} from "@zoonk/core/auth/hooks/use-email-code";
import { BusyContent, Button } from "@zoonk/ui/components/button";
import { CodeInput } from "@zoonk/ui/components/code-input";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { useExtracted } from "next-intl";
import { useId, useRef } from "react";

const CODE_STATUS_ID = "code-status";

/** What a kind of code says instead of a sign-in code's own words. */
type CodeWords = {
  checking?: Partial<Record<EmailCodeStatus, string>>;
  sending?: Partial<Record<EmailCodeSending, string>>;
};

/**
 * One line holds what the code's check or a new code's request answered, whichever came last: a
 * check clears the request's answer, and a new code clears the check's.
 */
function CodeStatus({
  resendStatus,
  status,
  words,
}: {
  resendStatus: EmailCodeSending;
  status: EmailCodeStatus;
  words?: CodeWords;
}) {
  const t = useExtracted();

  const resendMessages: Partial<Record<EmailCodeSending, string>> = {
    failed: t("We couldn’t send a new code. Try again."),
    rateLimited: t("Wait a minute, then ask for a new code."),
    sent: t("We emailed you again."),
    ...words?.sending,
  };

  const codeMessages: Partial<Record<EmailCodeStatus, string>> = {
    disposableEmail: t("Temporary emails don’t work. Use another."),
    error: t("Something went wrong. Try again in a moment."),
    expired: t("This code expired."),
    rateLimited: t("Too many tries. Try again in a minute."),
    tooManyAttempts: t("Too many wrong tries."),
    wrongCode: t("That code isn’t right. Try again."),
    ...words?.checking,
  };

  const resendMessage = resendMessages[resendStatus];

  return (
    <AuthStatus id={CODE_STATUS_ID} tone={resendStatus === "sent" ? "quiet" : "error"}>
      {resendMessage ?? codeMessages[status]}
    </AuthStatus>
  );
}

/**
 * Entering a code we emailed, whatever it's for. `children` is the way to change the address.
 * `renderFrame` draws the screen of a step that isn't sign-in's own, with its main action in its bar.
 */
export function CodeEntryForm({
  children,
  codeLength,
  entry,
  renderFrame,
  words,
}: {
  children: React.ReactNode;
  codeLength: number;
  entry: ReturnType<typeof useCodeEntry>;
  renderFrame?: (step: { action: React.ReactNode; form: React.ReactNode }) => React.ReactNode;
  words?: CodeWords;
}) {
  const t = useExtracted();
  const formId = useId();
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
  } = entry;

  const form = (
    <AuthForm id={formId} onSubmit={handleSubmit} ref={formRef}>
      <CodeInput
        aria-describedby={CODE_STATUS_ID}
        aria-label={t("Code from the email")}
        autoFocus
        disabled={isCodeGone}
        invalid={isInvalid}
        key={codeRound}
        length={codeLength}
        onChange={setCode}
        onComplete={() => formRef.current?.requestSubmit()}
      />

      {!renderFrame && (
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
      )}

      <CodeStatus resendStatus={sending} status={status} words={words} />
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

        {children}
      </OTPLinks>
    </AuthForm>
  );

  if (!renderFrame) {
    return form;
  }

  return renderFrame({
    action: isCodeGone ? (
      <EnterButton
        aria-describedby={CODE_STATUS_ID}
        autoFocus
        busy={isSending}
        className="grow lg:grow-0"
        key="resend"
        onClick={sendNewCode}
        type="button"
      >
        {t("Send a new code")}
      </EnterButton>
    ) : (
      <EnterButton
        busy={isChecking}
        className="grow lg:grow-0"
        disabled={!canSubmit}
        enter="host"
        form={formId}
        key="check"
        type="submit"
      >
        {t("Continue")}
      </EnterButton>
    ),
    form,
  });
}
