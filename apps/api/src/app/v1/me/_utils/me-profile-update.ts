import { errors, httpStatus } from "@/lib/api-errors";
import { getAuthError } from "@zoonk/auth/errors";
import { NameRefusedError } from "@zoonk/core/users/name-refused-error";

export function getProfileUpdateErrorResponse(error: unknown) {
  if (error instanceof NameRefusedError) {
    return errors.unprocessableEntity(error.message);
  }

  const authError = getAuthError(error);

  if (!authError) {
    return null;
  }

  if (authError.statusCode === httpStatus.unauthorized) {
    return errors.unauthorized();
  }

  if (authError.code === "USERNAME_IS_ALREADY_TAKEN") {
    return errors.conflict("Username is already taken");
  }

  if (
    authError.statusCode === httpStatus.badRequest ||
    authError.statusCode === httpStatus.unprocessableEntity
  ) {
    return errors.badRequest(authError.message);
  }

  return null;
}
