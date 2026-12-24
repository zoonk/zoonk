import { NEED_PARAM } from "@/lib/site-paths";
import { getStartHref } from "@/lib/start-path";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { SiteBar, SiteBarField, SiteBarSubmit } from "@zoonk/ui/components/site-bar";
import { formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { BoxExample } from "./box-example";

const NO_EXAMPLES: readonly string[] = [];

/** The public pages' one action: a plain form, so it works before any script loads. */
export function TeamBox({
  currency,
  examples = NO_EXAMPLES,
  id,
  placeholder,
}: {
  currency: BillCurrency;
  /** Pressing one writes it in the box. */
  examples?: readonly string[];
  id: string;
  placeholder: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <div className="st-start">
      <SiteBar action={getStartHref({ locale })} method="get">
        <SiteBarField
          enterKeyHint="go"
          id={id}
          label={t({
            description:
              "Starts the sentence a visitor finishes in the box with what their team has to learn: “Our team needs better Excel”, “Our team needs to calm angry customers”.",
            message: "Our team needs",
          })}
          name={NEED_PARAM}
          placeholder={placeholder}
        />
        <SiteBarSubmit>
          {t({
            description:
              "The button beside “Our team needs …”: it shows the course for what was typed, before any account.",
            message: "See it",
          })}
        </SiteBarSubmit>
      </SiteBar>
      {examples.length > 0 && (
        <div aria-label={t("Examples")} className="st-choices" role="group">
          {examples.map((words) => (
            <BoxExample
              fieldId={id}
              href={getStartHref({ locale, need: words })}
              key={words}
              words={words}
            />
          ))}
        </div>
      )}
      <p className="st-note text-balance">
        {t({
          description: "Under the box. {price} is a price, such as $5.",
          message:
            "Start free, no account needed. With your team, {price} a month for each person, plus the AI you use.",
          values: { price: formatPrice(TEAM_PRICES[currency].person, currency, locale) },
        })}
      </p>
    </div>
  );
}
