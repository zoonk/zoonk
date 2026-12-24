import { useExtracted } from "next-intl";
import { linkCompanyTerms } from "../../company-terms-link";

/** Subscribing goes straight to Stripe's page, so what it agrees to is said here, beside the price. */
export function PlanTerms() {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm">
      {t.rich({
        description:
          "Under the price of a company's subscription, over the Subscribe button. <terms> is a link to what the company agrees to.",
        message: "By subscribing, you agree to our <terms>terms for companies</terms>.",
        values: { terms: linkCompanyTerms },
      })}
    </p>
  );
}
