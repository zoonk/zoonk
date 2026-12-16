"use client";

import { AuthForm, AuthStatus, AuthSubmit } from "@/components/auth-form";
import { OTPActions, OTPInput, OTPLinks, OTP_LENGTH, OTP_LINK_CLASS } from "@/components/otp";
import { authClient } from "@zoonk/auth/client/email-otp";
import { DISPOSABLE_EMAIL_ERROR_CODE } from "@zoonk/auth/email-signup-contract";
import { BusyContent, Button } from "@zoonk/ui/components/button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { getCallbackHref, type getLoginHref } from "../../_utils/auth-redirect";
import { ChangeEmailLink } from "./change-email-link";

const TOO_MANY_REQUESTS = 429;
const CODE_STATUS_ID = "code-status";

/** Auth deletes a code that expired or had too many wrong tries, so those two wait for a new code. */
type OTPStatus =
  | "idle"
  | "pending"
  | "wrongCode"
  | "expired"
  | "tooManyAttempts"
  | "rateLimited"
  | "disposableEmail"
  | "error";

type ResendStatus = "idle" | "sending" | "sent" | "rateLimited" | "failed";

function getErrorStatus(error: { code?: string; status: number }): OTPStatus {
  if (error.code === DISPOSABLE_EMAIL_ERROR_CODE) {
    return "disposableEmail";
  }

  if (error.code === "TOO_MANY_ATTEMPTS") {
    return "tooManyAttempts";
  }

  if (error.code === "OTP_EXPIRED") {
    return "expired";
  }

  if (error.status === TOO_MANY_REQUESTS) {
    return "rateLimited";
  }

  return error.code === "INVALID_OTP" ? "wrongCode" : "error";
}

function needsNewCode(status: OTPStatus): boolean {
  return status === "expired" || status === "tooManyAttempts";
}

function canTryAnotherCode(answer: OTPStatus | "signedIn"): boolean {
  return answer === "wrongCode" || answer === "error";
}

async function signInWithCode({
  email,
  otp,
}: {
  email: string;
  otp: string;
}): Promise<OTPStatus | "signedIn"> {
  const { data: result, error } = await safeAsync(() => authClient.signIn.emailOtp({ email, otp }));

  if (error) {
    return "error";
  }

  return result.error ? getErrorStatus(result.error) : "signedIn";
}

async function sendNewSignInCode(email: string): Promise<ResendStatus> {
  const { data: result, error } = await safeAsync(() =>
    authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" }),
  );

  if (error) {
    return "failed";
  }

  if (result.error) {
    return result.error.status === TOO_MANY_REQUESTS ? "rateLimited" : "failed";
  }

  return result.data.success ? "sent" : "failed";
}

function readCode(form: HTMLFormElement): string {
  return parseFormField(new FormData(form), "otp") ?? "";
}

/**
 * One line holds what the code's check or a new code's request answered, whichever came last: a
 * check clears the request's answer, and a new code clears the check's.
 */
function CodeStatus({ resendStatus, status }: { resendStatus: ResendStatus; status: OTPStatus }) {
  const t = useExtracted();

  const resendMessages: Partial<Record<ResendStatus, string>> = {
    failed: t("We couldn’t send a new code. Try again."),
    rateLimited: t("Wait a minute, then ask for a new code."),
    sent: t("We emailed you again."),
  };

  const codeMessages: Partial<Record<OTPStatus, string>> = {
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

function useResendCode(email: string) {
  const [status, setStatus] = useState<ResendStatus>("idle");

  const resend = async (): Promise<boolean> => {
    setStatus("sending");

    const sendStatus = await sendNewSignInCode(email);
    setStatus(sendStatus);
    return sendStatus === "sent";
  };

  return { clear: () => setStatus("idle"), resend, status };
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
  /**
   * A ref, since state lags an answer until it renders: a code finished in between must be neither
   * dropped nor tried against a gone code.
   */
  const isLockedRef = useRef(false);
  const [status, setStatus] = useState<OTPStatus>("idle");
  const [codeRound, setCodeRound] = useState(0);
  const [code, setCode] = useState("");
  /** Checking it again would only spend one of the code's few tries on the same answer. */
  const [rejectedCode, setRejectedCode] = useState<string | null>(null);
  const resendCode = useResendCode(email);
  const isCodeGone = needsNewCode(status);
  const isChecking = status === "pending";
  const canResend = !isChecking && resendCode.status !== "sending";

  /** Auth turns away a check that overlaps another, so codes are checked one at a time. */
  const checkCode = async ({
    form,
    otp,
  }: {
    form: HTMLFormElement;
    otp: string;
  }): Promise<{ answer: OTPStatus | "signedIn"; otp: string }> => {
    const answer = await signInWithCode({ email, otp });
    const latestCode = readCode(form);
    const isNewerCode = latestCode.length === OTP_LENGTH && latestCode !== otp;

    if (canTryAnotherCode(answer) && isNewerCode) {
      return checkCode({ form, otp: latestCode });
    }

    return { answer, otp };
  };

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isLockedRef.current || resendCode.status === "sending") {
      return;
    }

    const form = event.currentTarget;
    const otp = readCode(form);

    if (otp.length !== OTP_LENGTH || otp === rejectedCode) {
      return;
    }

    isLockedRef.current = true;
    resendCode.clear();
    setStatus("pending");

    const checked = await checkCode({ form, otp });
    const { answer } = checked;

    if (answer !== "signedIn") {
      isLockedRef.current = needsNewCode(answer);
      setRejectedCode(answer === "wrongCode" ? checked.otp : null);
      setStatus(answer);
      return;
    }

    // A full load, not a client navigation: the router may still hold the callback as it rendered
    // before sign-in (no session), which sent the learner back to the email form on the first try.
    globalThis.location.assign(getCallbackHref(redirectTo));
  };

  const sendNewCode = async () => {
    if (await resendCode.resend()) {
      isLockedRef.current = false;
      setStatus("idle");
      setCode("");
      setRejectedCode(null);
      setCodeRound((round) => round + 1);
    }
  };

  return (
    <AuthForm onSubmit={handleSubmit} ref={formRef}>
      <OTPInput
        aria-describedby={CODE_STATUS_ID}
        aria-label={t("Code from the email")}
        autoFocus
        disabled={isCodeGone}
        invalid={isCodeGone || (status === "wrongCode" && code === rejectedCode)}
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
            busy={resendCode.status === "sending"}
            className="w-full"
            icon={<SendIcon aria-hidden="true" />}
            onClick={sendNewCode}
            size="lg"
            type="button"
          >
            {t("Send a new code")}
          </Button>
        ) : (
          <AuthSubmit
            disabled={
              code.length !== OTP_LENGTH || code === rejectedCode || resendCode.status === "sending"
            }
            isLoading={isChecking}
          >
            {t("Continue")}
          </AuthSubmit>
        )}
      </OTPActions>

      <CodeStatus
        resendStatus={resendCode.status}
        status={status === "wrongCode" && code !== rejectedCode ? "idle" : status}
      />
      <OTPLinks>
        {!isCodeGone && (
          <button
            aria-busy={resendCode.status === "sending" || undefined}
            aria-disabled={!canResend || undefined}
            className={OTP_LINK_CLASS}
            onClick={canResend ? sendNewCode : undefined}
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
