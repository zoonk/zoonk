import { createErrorResponse, httpStatus } from "./api-errors";

/** Answered wherever a company's plan starts, until the person accepts what the company sees. */
export function companyConsentNeeded(brandSlug: string) {
  return createErrorResponse({
    code: "CONSENT_NEEDED",
    details: { brandSlug },
    message: "The person hasn't accepted what this company sees about them",
    status: httpStatus.conflict,
  });
}
