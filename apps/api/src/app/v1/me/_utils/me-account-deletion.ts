import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { AccountDeletionEmailMismatchError } from "@zoonk/auth/email-deletion-contract";
import { getAuthError } from "@zoonk/auth/errors";
import { AppleAuthorizationError, NativeAppleAccountError } from "@zoonk/auth/native-apple";

function getEmailOTPDeletionError(code?: string) {
  if (code === "INVALID_OTP") {
    return {
      code: "ACCOUNT_DELETION_INVALID_OTP",
      message: "The code is incorrect. Try again",
      status: httpStatus.badRequest,
    };
  }

  if (code === "OTP_EXPIRED") {
    return {
      code: "ACCOUNT_DELETION_OTP_EXPIRED",
      message: "The code has expired. Request a new code and try again",
      status: httpStatus.badRequest,
    };
  }

  if (code === "TOO_MANY_ATTEMPTS") {
    return {
      code: "ACCOUNT_DELETION_OTP_LOCKED",
      message: "Too many incorrect attempts. Request a new code and try again",
      status: httpStatus.forbidden,
    };
  }

  return null;
}

/** A 401 tells an app its session ended, so a confirmation that isn't this account's is a 403. */
export function getAccountDeletionErrorResponse(error: unknown) {
  if (error instanceof AccountDeletionEmailMismatchError) {
    return createErrorResponse({
      code: "ACCOUNT_DELETION_EMAIL_MISMATCH",
      message: "Email authorization does not match this account",
      status: httpStatus.forbidden,
    });
  }

  if (
    error instanceof NativeAppleAccountError ||
    (error instanceof AppleAuthorizationError && error.reason === "invalidCredential")
  ) {
    return createErrorResponse({
      code: "ACCOUNT_DELETION_APPLE_MISMATCH",
      message: "Apple authorization does not match this account",
      status: httpStatus.forbidden,
    });
  }

  const authError = getAuthError(error);

  if (!authError) {
    return null;
  }

  if (authError.statusCode === httpStatus.unauthorized) {
    return errors.unauthorized();
  }

  const emailOTPError = getEmailOTPDeletionError(authError.code);

  if (emailOTPError) {
    return createErrorResponse(emailOTPError);
  }

  if (authError.code === "SESSION_EXPIRED" || authError.code === "SESSION_NOT_FRESH") {
    return errors.forbidden("Sign in again to delete your account");
  }

  return null;
}
