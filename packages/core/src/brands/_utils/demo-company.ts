/**
 * The private company AI tools' reviewers try, which `write-demo-company.ts` writes. The id stays the
 * same, so a tool someone connected goes on working after the demo starts over.
 */
export const DEMO_COMPANY_ID = "01a2f000-0000-7000-8000-0000000000d0";

/** It has no plan, so only what an AI tool reads or suggests goes past the check for one. */
export function isDemoCompany(organizationId: string): boolean {
  return organizationId === DEMO_COMPANY_ID;
}
