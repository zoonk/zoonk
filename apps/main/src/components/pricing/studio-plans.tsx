import { TreeLines } from "@/components/marketing/tree-lines";
import { CheckItem } from "@/components/public/check-mark";
import { PageStartMark } from "@/components/public/page-start";
import { Variant, VariantSwitch, VariantSwitchOption } from "@/components/public/variant-switch";
import { getAppLocale } from "@/i18n/locale";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { type PriceInfo, formatPrice } from "@zoonk/utils/currency";
import { getExtracted } from "next-intl/server";
import { getMonthlyEquivalent, getYearlyPriceComparison } from "./billing-prices";
import { PlanNextStep } from "./for-viewer";
import { FreePlanAction, getFreePlanItems } from "./free-plan";
import { PlanSummary, keepNumbersWithWords } from "./plan-includes";
import { getPlusBenefits } from "./plus-benefits";
import { BILLING_PERIODS, DEFAULT_PERIOD, PlusAction } from "./plus-plan";
import { getPlanSummaries } from "./pricing-words";

const BILLING_SWITCH = "pricing-billing";
const TREE_STYLE: CSSPropertiesWithVariables = { "--tree-n": "2" };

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

function Price({ amount, per }: { amount: string; per?: string }) {
  const { after, before, number } = splitPrice(amount);

  return (
    <p className="st-price">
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
    <div className="st-plan-inc">
      <p className="st-psum">
        <PlanSummary summary={summary} />
      </p>
      <ul>
        {items.map((item) => (
          <CheckItem key={item.id}>{keepNumbersWithWords(item.text)}</CheckItem>
        ))}
      </ul>
    </div>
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
    <section aria-labelledby="free-plan" className="st-plate st-plan">
      <div className="st-pn">
        <h2 id="free-plan">{summaries.free.name}</h2>
      </div>

      <div>{currency && <Price amount={formatPrice(0, currency, locale)} />}</div>

      <div className="st-plan-next">
        <PlanNextStep
          render={(reader) => (
            <>
              {reader.status !== "visitor" && <PageStartMark />}
              <FreePlanAction viewerState={reader} />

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
          per={t("per year")}
        />
        <p className="st-pnote">
          {t("That’s {amount} a month.", {
            amount: formatPrice(monthlyEquivalent.amount, monthlyEquivalent.currency, locale),
          })}
        </p>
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
    <section aria-labelledby="plus-plan" className="st-plate st-plan">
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
              {t("Monthly")}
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
 * The two plans hanging from the goal box: the box is how to start free, and the hairlines end on
 * Free and Plus. Prices come from the billing provider; each reader sees their own next step.
 */
export async function StudioPlans({
  monthlyPrice,
  yearlyPrice,
}: {
  monthlyPrice: PriceInfo | null;
  yearlyPrice: PriceInfo | null;
}) {
  const t = await getExtracted("marketing");
  const currency = (monthlyPrice ?? yearlyPrice)?.currency ?? null;

  return (
    <>
      <div className="st-tree" style={TREE_STYLE}>
        <TreeLines active={null} count={2} />
        <p className="st-note st-tree-note" id="goal-note">
          {t("Start free, no account needed.")}
        </p>
      </div>

      <div className="st-plans">
        <FreePlate currency={currency} />
        <PlusPlate monthlyPrice={monthlyPrice} yearlyPrice={yearlyPrice} />
      </div>
    </>
  );
}
