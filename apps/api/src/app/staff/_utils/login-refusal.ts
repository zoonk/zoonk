import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";

export function loginRefusal(status: "forbidden" | "missingScope" | "unauthorized") {
  switch (status) {
    case "unauthorized":
      return errors.unauthorized("Run `pnpm zoonk login` to sign in.");
    case "forbidden":
      return errors.forbidden("This login does not have staff access.");
    case "missingScope":
      return createErrorResponse({
        code: "SCOPE_REQUIRED",
        message:
          "This login can only read. Run `pnpm zoonk login` again to propose fixes, draft lessons or apply repairs.",
        status: httpStatus.forbidden,
      });
    default:
      return status satisfies never;
  }
}
