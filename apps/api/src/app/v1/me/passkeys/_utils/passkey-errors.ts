import { getEmailSessionErrorResponse } from "@/app/v1/sessions/_utils/session-errors";
import { accessErrorCodes } from "@/lib/access-error-codes";
import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { sessionErrorCodes } from "@/lib/session-error-codes";
import { getAuthError } from "@zoonk/auth/errors";

const unconfirmed = () =>
  createErrorResponse({
    code: sessionErrorCodes.passkeyConfirmationRequired,
    message: "Nothing proved this change in the last few minutes. Start again",
    status: httpStatus.forbidden,
  });

const REFUSALS = {
  accountRequired: () =>
    createErrorResponse({
      code: accessErrorCodes.accountRequired,
      message: "Passkeys need an account",
      status: httpStatus.unprocessableEntity,
    }),
  notFound: () => errors.notFound(),
  unauthorized: () => errors.unauthorized(),
  unconfirmed,
};

export function getPasskeyRefusal(status: keyof typeof REFUSALS) {
  return REFUSALS[status]();
}

export function getPasskeyErrorResponse(error: unknown) {
  const codeError = getEmailSessionErrorResponse(error);
  const authError = getAuthError(error);

  if (codeError || !authError) {
    return codeError;
  }

  if (authError.code === sessionErrorCodes.passkeyConfirmationRequired) {
    return unconfirmed();
  }

  if (authError.statusCode === httpStatus.unauthorized) {
    return errors.unauthorized();
  }

  return authError.statusCode === httpStatus.badRequest
    ? createErrorResponse({
        code: sessionErrorCodes.passkeyInvalid,
        message: "This passkey isn't valid, or came too late. Start again",
        status: httpStatus.badRequest,
      })
    : null;
}
