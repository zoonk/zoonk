import type Stripe from "stripe";

/** What marks everything Stripe holds for a company's plan, which Plus never touches. */
export const COMPANY_KIND = "company";

type CompanyEventHandler = (event: Stripe.Event) => Promise<void>;

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkCompanyEventHandler: CompanyEventHandler | undefined;
}

/** Core bills companies and depends on this package, so the webhook can't call it itself. */
export function registerCompanyEventHandler(handler: CompanyEventHandler): void {
  globalThis.zoonkCompanyEventHandler = handler;
}
