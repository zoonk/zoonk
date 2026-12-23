import { Cast } from "@/components/marketing/poster-art";
import { CheckItem } from "@/components/public/check-mark";
import { PageStartMark } from "@/components/public/page-start";
import { Variant, VariantSwitch, VariantSwitchOption } from "@/components/public/variant-switch";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
/* oxlint-disable no-magic-numbers -- Where a poster's pieces lie, in the design's pixels. */
import { Scene } from "@zoonk/ui/components/poster";
import { cn } from "@zoonk/ui/lib/utils";
import { type PriceInfo, formatPrice } from "@zoonk/utils/currency";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { getMonthlyEquivalent, getYearlyPriceComparison } from "./billing-prices";
import { PlanNextStep } from "./for-viewer";
import { FreePlanAction, getFreePlanItems } from "./free-plan";
import { PlanSummary, keepNumbersWithWords } from "./plan-includes";
import { getPlusBenefits } from "./plus-benefits";
import { PLUS_CTA_CLASS } from "./plus-cta";
import { BILLING_PERIODS, DEFAULT_PERIOD, PlusAction } from "./plus-plan";
import { getPlanSummaries } from "./pricing-words";

const BILLING_SWITCH = "pricing-billing";

/** A price as long as "119,000" is set smaller, so it stays on the card's one line. */
const LONG_PRICE = 6;

/** A formatted amount split around its number, so the currency sign can sit small beside it. */
function splitPrice(text: string) {
  const match =
    /^(?<before>\D*?)\s*(?<number>\d[\d.,\s\u00A0\u202F']*\d|\d)\s*(?<after>\D*)$/u.exec(text);

  return {
    after: match?.groups?.after ?? "",
    before: match?.groups?.before ?? "",
    number: match?.groups?.number ?? text,
  };
}

function Price({ amount, per }: { amount: string; per?: ReactNode }) {
  const { after, before, number } = splitPrice(amount);

  return (
    <p className="st-price" data-long={number.length >= LONG_PRICE || undefined}>
      <span className="sr-only">{amount}</span>
      <span aria-hidden="true" className="st-price-amount">
        {before && <i>{before}</i>}
        <b>{number}</b>
        {after && <i>{after}</i>}
      </span>
      {per && <span className="st-price-per">{per}</span>}
    </p>
  );
}

function Includes({ items, summary }: { items: { id: string; text: string }[]; summary: string }) {
  return (
    <ul className="st-plan-inc">
      <CheckItem className="st-psum">
        <PlanSummary summary={summary} />
      </CheckItem>
      {items.map((item) => (
        <CheckItem key={item.id}>{keepNumbersWithWords(item.text)}</CheckItem>
      ))}
    </ul>
  );
}

/** The page's own start: a visitor's filled button, as the goal box is on the other pages. */
async function VisitorStart() {
  const t = await getExtracted();

  return (
    <Link className={cn(buttonVariants({ size: "lg" }), PLUS_CTA_CLASS)} href="/start">
      <PageStartMark />
      {t("Build my plan")}
    </Link>
  );
}

async function FreePlate({ currency }: { currency: string | null }) {
  const [t, locale, summaries, includes] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getPlanSummaries(),
    getFreePlanItems(),
  ]);

  return (
    <section aria-labelledby="free-plan" className="st-card st-plan">
      <div className="st-pn">
        <h2 id="free-plan">{summaries.free.name}</h2>
      </div>

      <div>{currency && <Price amount={formatPrice(0, currency, locale)} />}</div>

      <div className="st-plan-next">
        <PlanNextStep
          render={(reader) => (
            <>
              {reader.status === "visitor" ? (
                <VisitorStart />
              ) : (
                <>
                  <PageStartMark />
                  <FreePlanAction viewerState={reader} />
                </>
              )}

              {(reader.status === "visitor" || reader.status === "guest") && (
                <p className="st-pnote">{t("No card needed.")}</p>
              )}
            </>
          )}
        />
      </div>

      <Includes items={includes.items} summary={includes.summary} />
    </section>
  );
}

async function PlusPrices({
  monthlyPrice,
  yearlyPrice,
}: {
  monthlyPrice: PriceInfo | null;
  yearlyPrice: PriceInfo | null;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const monthlyEquivalent = getMonthlyEquivalent({ yearlyPrice });

  if (!monthlyPrice) {
    return <p className="st-pnote">{t("Price shown at checkout")}</p>;
  }

  const monthly = (
    <Price
      amount={formatPrice(monthlyPrice.amount, monthlyPrice.currency, locale)}
      per={t("per month")}
    />
  );

  if (!yearlyPrice || !monthlyEquivalent) {
    return monthly;
  }

  return (
    <div className="grid">
      <Variant className="st-price-variant" name={BILLING_SWITCH} stacked value="monthly">
        {monthly}
      </Variant>

      <Variant className="st-price-variant" name={BILLING_SWITCH} stacked value="yearly">
        <Price
          amount={formatPrice(yearlyPrice.amount, yearlyPrice.currency, locale)}
          per={
            <>
              {t("per year")}
              <span className="block">
                {t("That’s {amount} a month.", {
                  amount: formatPrice(monthlyEquivalent.amount, monthlyEquivalent.currency, locale),
                })}
              </span>
            </>
          }
        />
      </Variant>
    </div>
  );
}

async function PlusPlate({
  monthlyPrice,
  yearlyPrice,
}: {
  monthlyPrice: PriceInfo | null;
  yearlyPrice: PriceInfo | null;
}) {
  const [t, locale, summaries, benefits] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getPlanSummaries(),
    getPlusBenefits(),
  ]);

  const comparison = getYearlyPriceComparison({ monthlyPrice, yearlyPrice });
  const hasChoice = Boolean(monthlyPrice && yearlyPrice);

  return (
    <section aria-labelledby="plus-plan" className="st-card st-plan">
      <div className="st-pn">
        <h2 id="plus-plan">{summaries.plus.name}</h2>

        {hasChoice && (
          <VariantSwitch
            aria-label={t("Billing period")}
            className="st-bill"
            defaultValue={DEFAULT_PERIOD}
            name={BILLING_SWITCH}
            values={BILLING_PERIODS}
          >
            <VariantSwitchOption
              defaultValue={DEFAULT_PERIOD}
              name={BILLING_SWITCH}
              value="monthly"
            >
              {t({
                description: "[billing-period] Paying every month, beside “Yearly”.",
                message: "Monthly",
              })}
            </VariantSwitchOption>

            <VariantSwitchOption defaultValue={DEFAULT_PERIOD} name={BILLING_SWITCH} value="yearly">
              {t("Yearly")}
              {comparison && (
                <em>
                  {t("save {amount}", {
                    amount: formatPrice(
                      comparison.savings.amount,
                      comparison.savings.currency,
                      locale,
                    ),
                  })}
                </em>
              )}
            </VariantSwitchOption>
          </VariantSwitch>
        )}
      </div>

      <div>
        <PlusPrices monthlyPrice={monthlyPrice} yearlyPrice={yearlyPrice} />
      </div>

      <div className="st-plan-next">
        <PlanNextStep
          render={(reader) => (
            <>
              <PlusAction
                visitorVariant="outline"
                billingSwitch={BILLING_SWITCH}
                hasChoice={hasChoice}
                viewerState={reader}
              />
              <p className="st-pnote">
                {t({
                  description:
                    "Reassurance next to the subscribe button: the learner can cancel whenever they want.",
                  message: "Cancel anytime.",
                })}
              </p>
            </>
          )}
        />
      </div>

      <Includes items={benefits.items} summary={benefits.summary} />
    </section>
  );
}

/**
 * The two plans over the first screen's edge, Zu standing on Plus. Prices come from the billing
 * provider; each reader sees their own next step.
 */
export function StudioPlans({
  monthlyPrice,
  yearlyPrice,
}: {
  monthlyPrice: PriceInfo | null;
  yearlyPrice: PriceInfo | null;
}) {
  const currency = (monthlyPrice ?? yearlyPrice)?.currency ?? null;

  return (
    <div className="st-plans">
      <FreePlate currency={currency} />

      <div>
        <Scene height={150} phone={106} width={550}>
          <Cast at={[320, 0, 190]} name="zu-cheer" phone={[215, 0, 134]} />
        </Scene>
        <PlusPlate monthlyPrice={monthlyPrice} yearlyPrice={yearlyPrice} />
      </div>
    </div>
  );
}
