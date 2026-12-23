"use client";

import { authClient } from "@zoonk/auth/client/email-otp";
import { DISPOSABLE_EMAIL_ERROR_CODE } from "@zoonk/auth/email-signup-contract";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { useRef, useState } from "react";

const TOO_MANY_REQUESTS = 429;

/** Auth deletes a code that expired or had too many wrong tries, so those two wait for a new code. */
export type EmailCodeStatus =
  | "disposableEmail"
  | "error"
  | "expired"
  | "idle"
  | "pending"
  | "rateLimited"
  | "tooManyAttempts"
  | "wrongCode";

export type EmailCodeSending = "failed" | "idle" | "rateLimited" | "sending" | "sent";

export type EmailCodeAnswer = EmailCodeStatus | "signedIn";

export type EmailCodeSent = Exclude<EmailCodeSending, "idle" | "sending">;

function getErrorStatus(error: { code?: string; status: number }): EmailCodeStatus {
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

function needsNewCode(status: EmailCodeAnswer): boolean {
  return status === "expired" || status === "tooManyAttempts";
}

function canTryAnotherCode(answer: EmailCodeAnswer): boolean {
  return answer === "wrongCode" || answer === "error";
}

async function signInWithCode(input: { email: string; otp: string }): Promise<EmailCodeAnswer> {
  const { data: result, error } = await safeAsync(() => authClient.signIn.emailOtp(input));

  if (error) {
    return "error";
  }

  return result.error ? getErrorStatus(result.error) : "signedIn";
}

export async function sendEmailCode(email: string): Promise<EmailCodeSent> {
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
 * Entering a code we emailed, which `signIn` checks and `send` mails again. The form names its code
 * field `otp` and takes `handleSubmit`; `codeRound` keys the field, so a new code starts it over.
 */
export function useCodeEntry({
  codeLength,
  onSignedIn,
  send,
  signIn,
}: {
  codeLength: number;
  onSignedIn: () => void;
  send: () => Promise<EmailCodeSent>;
  signIn: (otp: string) => Promise<EmailCodeAnswer>;
}) {
  /**
   * A ref, since state lags an answer until it renders: a code finished in between must be neither
   * dropped nor tried against a gone code.
   */
  const isLockedRef = useRef(false);
  const [status, setStatus] = useState<EmailCodeStatus>("idle");
  const [sending, setSending] = useState<EmailCodeSending>("idle");
  const [codeRound, setCodeRound] = useState(0);
  const [code, setCode] = useState("");
  /** Checking it again would only spend one of the code's few tries on the same answer. */
  const [rejectedCode, setRejectedCode] = useState<string | null>(null);

  const isCodeGone = needsNewCode(status);
  const isChecking = status === "pending";
  const isSending = sending === "sending";
  const isRejected = status === "wrongCode" && code === rejectedCode;

  /** Auth turns away a check that overlaps another, so codes are checked one at a time. */
  const checkCode = async ({
    form,
    otp,
  }: {
    form: HTMLFormElement;
    otp: string;
  }): Promise<{ answer: EmailCodeAnswer; otp: string }> => {
    const answer = await signIn(otp);
    const latestCode = readCode(form);
    const isNewerCode = latestCode.length === codeLength && latestCode !== otp;

    if (canTryAnotherCode(answer) && isNewerCode) {
      return checkCode({ form, otp: latestCode });
    }

    return { answer, otp };
  };

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isLockedRef.current || isSending) {
      return;
    }

    const form = event.currentTarget;
    const otp = readCode(form);

    if (otp.length !== codeLength || otp === rejectedCode) {
      return;
    }

    isLockedRef.current = true;
    setSending("idle");
    setStatus("pending");

    const checked = await checkCode({ form, otp });
    const { answer } = checked;

    if (answer !== "signedIn") {
      isLockedRef.current = needsNewCode(answer);
      setRejectedCode(answer === "wrongCode" ? checked.otp : null);
      setStatus(answer);
      return;
    }

    onSignedIn();
  };

  const sendNewCode = async () => {
    setSending("sending");
    const sent = await send();
    setSending(sent);

    if (sent === "sent") {
      isLockedRef.current = false;
      setStatus("idle");
      setCode("");
      setRejectedCode(null);
      setCodeRound((round) => round + 1);
    }
  };

  return {
    canSend: !isChecking && !isSending,
    canSubmit: code.length === codeLength && code !== rejectedCode && !isSending,
    codeRound,
    handleSubmit,
    isChecking,
    isCodeGone,
    isInvalid: isCodeGone || isRejected,
    isSending,
    sendNewCode,
    sending,
    setCode,
    /** A rejected code's answer goes once the person edits it. */
    status: status === "wrongCode" && !isRejected ? ("idle" as const) : status,
  };
}

/** Entering the code that signs `email` in to Zoonk. */
export function useEmailCode({
  email,
  ...entry
}: {
  codeLength: number;
  email: string;
  onSignedIn: () => void;
}) {
  return useCodeEntry({
    ...entry,
    send: () => sendEmailCode(email),
    signIn: (otp) => signInWithCode({ email, otp }),
  });
}
