import type Stripe from "stripe";

/** What marks everything Stripe holds for a company's plan, which Plus never touches. */
export const COMPANY_KIND = "company";
/** The same for a school's. */
export const SCHOOL_KIND = "school";

const ORGANIZATION_KINDS = [COMPANY_KIND, SCHOOL_KIND] as const;
export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number];

export function findOrganizationKind(kind: string | undefined): OrganizationKind | undefined {
  return ORGANIZATION_KINDS.find((known) => known === kind);
}

type CompanyEventHandler = (event: Stripe.Event, kind: OrganizationKind) => Promise<void>;

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkCompanyEventHandler: CompanyEventHandler | undefined;
}

/** Core bills companies and depends on this package, so the webhook can't call it itself. */
export function registerCompanyEventHandler(handler: CompanyEventHandler): void {
  globalThis.zoonkCompanyEventHandler = handler;
}
