"use server";

import { httpStatus } from "@/lib/api-errors";
import { DISPOSABLE_EMAIL_ERROR_CODE } from "@zoonk/auth/email-signup-contract";
import { getAuthError } from "@zoonk/auth/errors";
import { createEmailSignInCode } from "@zoonk/auth/native-sessions";
import { findOwnDomainLoginUrl } from "@zoonk/core/brands/sites/sign-in-company";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getAppProtocol } from "@zoonk/utils/origin";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getOtpHref, isExpiredLogin } from "../../_utils/auth-redirect";
import { saveCodeEmail } from "../../_utils/code-email";
import { getNewLoginUrl } from "../../_utils/return-app";

export type VerificationOTPState = {
  email?: string;
  /** Set when this login expired, so no code was sent. */
  newLoginUrl?: string;
  status: "idle" | "invalidEmail" | "disposableEmail" | "rateLimited" | "error";
};

const CLIENT_ERROR = 400;

/**
 * Better Auth's server-side email validation is stricter than the browser's, so an email it rejects
 * becomes a form error instead of a Server Components crash, as does a request its
 * rate limit refuses.
 */
function getExpectedVerificationOTPErrorState(error: unknown): VerificationOTPState | null {
  const authError = getAuthError(error);

  if (authError?.code === DISPOSABLE_EMAIL_ERROR_CODE) {
    return { status: "disposableEmail" };
  }

  if (authError?.code === "INVALID_EMAIL" || authError?.message === "Invalid email") {
    return { status: "invalidEmail" };
  }

  const statusCode = authError?.statusCode ?? httpStatus.internalError;

  if (statusCode === httpStatus.tooManyRequests) {
    return { status: "rateLimited" };
  }

  return statusCode >= CLIENT_ERROR && statusCode < httpStatus.internalError
    ? { status: "error" }
    : null;
}

/** A Server Action has no request URL; Better Auth resolves its host from the headers. */
async function sendSignInCode({
  email,
  requestHeaders,
}: {
  email: string;
  requestHeaders: Headers;
}) {
  await createEmailSignInCode({
    email,
    headers: requestHeaders,
    requestURL: `${getAppProtocol()}://${requestHeaders.get("host")}`,
  });
}

export async function sendVerificationOTPAction(
  _previousState: VerificationOTPState,
  formData: FormData,
): Promise<VerificationOTPState> {
  const email = parseFormField(formData, "email");
  const requestHeaders = await headers();
  const locale = getSupportedLocaleFromLanguage(parseFormField(formData, "locale") ?? "");
  const redirectTo = parseFormField(formData, "redirectTo");

  if (redirectTo && isExpiredLogin(redirectTo)) {
    const newLoginUrl = (await findOwnDomainLoginUrl(redirectTo)) ?? getNewLoginUrl(redirectTo);
    return { newLoginUrl, status: "idle" };
  }

  if (!email) {
    return { status: "invalidEmail" };
  }

  const { error } = await safeAsync(() => sendSignInCode({ email, requestHeaders }));

  if (error) {
    const expectedState = getExpectedVerificationOTPErrorState(error);

    if (expectedState) {
      return { ...expectedState, email };
    }

    throw error;
  }

  const codeId = await saveCodeEmail(email);
  redirect(getOtpHref({ codeId, locale, redirectTo }));
}
