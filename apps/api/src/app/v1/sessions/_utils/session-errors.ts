import { accessErrorCodes } from "@/lib/access-error-codes";
import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { authRateLimitError } from "@/lib/auth-rate-limit-error";
import { sessionErrorCodes } from "@/lib/session-error-codes";
import { DISPOSABLE_EMAIL_ERROR_MESSAGE } from "@zoonk/auth/email-signup-contract";
import { getAuthError } from "@zoonk/auth/errors";
import { AppleAuthorizationError, NativeAppleAccountError } from "@zoonk/auth/native-apple";
import { RESTORE_KEY_ERROR_CODES } from "@zoonk/auth/restore-keys/restore-key-contract";

function isInvalidSocialAuthorization(error: unknown) {
  return getAuthError(error)?.statusCode === httpStatus.unauthorized;
}

function getAccountDisabledErrorResponse(error: unknown) {
  const authError = getAuthError(error);

  return authError?.code === "BANNED_USER"
    ? createErrorResponse({
        code: sessionErrorCodes.accountDisabled,
        message: "This account is disabled",
        status: httpStatus.forbidden,
      })
    : null;
}

/** Native apps send no fetch metadata, so only a request claiming a browser page needs a trusted Origin. */
function getUntrustedOriginErrorResponse(error: unknown) {
  return getAuthError(error)?.code === accessErrorCodes.untrustedOrigin
    ? createErrorResponse({
        code: accessErrorCodes.untrustedOrigin,
        message: "This request comes from a page Zoonk doesn't trust",
        status: httpStatus.forbidden,
      })
    : null;
}

function getSharedSessionErrorResponse(error: unknown) {
  const authError = getAuthError(error);

  if (authError?.code === sessionErrorCodes.disposableEmail) {
    return createErrorResponse({
      code: sessionErrorCodes.disposableEmail,
      message: DISPOSABLE_EMAIL_ERROR_MESSAGE,
      status: httpStatus.badRequest,
    });
  }

  return (
    getUntrustedOriginErrorResponse(error) ??
    authRateLimitError(error) ??
    getAccountDisabledErrorResponse(error)
  );
}

export function getEmailSessionErrorResponse(error: unknown) {
  const sharedError = getSharedSessionErrorResponse(error);

  if (sharedError) {
    return sharedError;
  }

  const authError = getAuthError(error);

  if (authError?.code === "INVALID_OTP") {
    return createErrorResponse({
      code: sessionErrorCodes.emailCodeInvalid,
      message: "The code is incorrect. Try again",
      status: httpStatus.badRequest,
    });
  }

  if (authError?.code === "OTP_EXPIRED") {
    return createErrorResponse({
      code: sessionErrorCodes.emailCodeExpired,
      message: "The code has expired. Request a new code and try again",
      status: httpStatus.badRequest,
    });
  }

  if (authError?.code === "TOO_MANY_ATTEMPTS") {
    return createErrorResponse({
      code: sessionErrorCodes.emailCodeLocked,
      message: "Too many incorrect attempts. Request a new code and try again",
      status: httpStatus.forbidden,
    });
  }

  return null;
}

export function getGoogleSessionErrorResponse(error: unknown) {
  const sharedError = getSharedSessionErrorResponse(error);

  if (sharedError) {
    return sharedError;
  }

  if (isInvalidSocialAuthorization(error)) {
    return createErrorResponse({
      code: sessionErrorCodes.googleAuthorizationInvalid,
      message: "Google authorization is invalid or expired",
      status: httpStatus.unauthorized,
    });
  }

  return null;
}

export function getAppleSessionErrorResponse(error: unknown) {
  const sharedError = getSharedSessionErrorResponse(error);

  if (sharedError) {
    return sharedError;
  }

  if (
    error instanceof NativeAppleAccountError ||
    (error instanceof AppleAuthorizationError && error.reason === "invalidCredential") ||
    isInvalidSocialAuthorization(error)
  ) {
    return createErrorResponse({
      code: sessionErrorCodes.appleAuthorizationInvalid,
      message: "Apple authorization is invalid or expired",
      status: httpStatus.unauthorized,
    });
  }

  return null;
}

export function getPasskeySessionErrorResponse(error: unknown) {
  const sharedError = getSharedSessionErrorResponse(error);
  const authError = getAuthError(error);

  if (sharedError || !authError) {
    return sharedError;
  }

  if (authError.code === sessionErrorCodes.passkeyNotFound) {
    return createErrorResponse({
      code: sessionErrorCodes.passkeyNotFound,
      message: "This passkey was deleted from its account",
      status: httpStatus.unauthorized,
    });
  }

  return authError.statusCode === httpStatus.badRequest ||
    authError.statusCode === httpStatus.unauthorized
    ? createErrorResponse({
        code: sessionErrorCodes.passkeyInvalid,
        message: "This passkey's answer isn't valid, or came too late. Start again",
        status: httpStatus.badRequest,
      })
    : null;
}

const restoreKeyErrorCodes = new Set<string>(Object.values(RESTORE_KEY_ERROR_CODES));

function getRestoreKeyRefusal(error: unknown) {
  const authError = getAuthError(error);

  return authError?.code && authError.statusCode && restoreKeyErrorCodes.has(authError.code)
    ? createErrorResponse({
        code: authError.code,
        message: authError.message,
        status: authError.statusCode,
      })
    : null;
}

export function getRestoreKeyErrorResponse(error: unknown) {
  if (getAuthError(error)?.statusCode === httpStatus.unauthorized) {
    return errors.unauthorized();
  }

  if (getAuthError(error)?.code === accessErrorCodes.botDetected) {
    return createErrorResponse({
      code: accessErrorCodes.botDetected,
      message: "This request looks automated",
      status: httpStatus.forbidden,
    });
  }

  return getSharedSessionErrorResponse(error) ?? getRestoreKeyRefusal(error);
}

export function getRestoreKeySessionErrorResponse(error: unknown) {
  return getSharedSessionErrorResponse(error) ?? getRestoreKeyRefusal(error);
}
