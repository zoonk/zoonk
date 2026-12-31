import { createErrorResponse, httpStatus } from "./api-errors";

export function companyConsentNeeded(brandSlug: string) {
  return createErrorResponse({
    code: "CONSENT_NEEDED",
    details: { brandSlug },
    message: "The person hasn't accepted what this company sees about them",
    status: httpStatus.conflict,
  });
}
