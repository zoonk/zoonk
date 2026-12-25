import { Variant, VariantSwitch, VariantSwitchOption } from "@/components/public/variant-switch";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { type PriceInfo, formatPrice } from "@zoonk/utils/currency";
import { getExtracted } from "next-intl/server";
import { type ComponentType } from "react";
import { getMonthlyEquivalent, getYearlySavings } from "./billing-prices";
import {
  PLAN_CARD_CLASS,
  PLAN_CARD_ROWS_CLASS,
  PLAN_NAME_ROW_CLASS,
  PLAN_PRICE_CLASS,
  PlanPrice,
} from "./plan-includes";
import { PlusBenefits } from "./plus-benefits";
import { PLAN_ACTION_NOTE_CLASS, PLUS_CTA_CLASS } from "./plus-cta";
import { getPlanSummaries } from "./pricing-words";
import { SubscribeButton } from "./subscribe-button";

export type PlusViewerState =
  | { status: "free" }
  | { status: "guest" }
  | { status: "subscribed" }
  | { status: "visitor" };

const BILLING_PERIODS = ["monthly", "yearly"] as const;

/** Where a long language's yearly saving doesn't fit beside "Yearly", it drops under it inside the option. */
const BILLING_SWITCH_CLASS = "flex max-w-full";

/** Not the tab piece: it has to look pressable. */
const BILLING_OPTION_CLASS =
  "text-compact border-input bg-background text-muted-foreground has-checked:bg-selected-tint has-checked:text-foreground has-focus-visible:ring-ring/50 hit-area not-has-checked:hover:bg-muted flex min-h-8 flex-wrap items-center gap-x-1.5 border px-3 py-1 font-medium whitespace-nowrap transition-colors first:rounded-l-lg last:-ml-px last:rounded-r-lg has-focus-visible:z-10 has-focus-visible:ring-[3px]";

const DEFAULT_PERIOD = "monthly";
const PLUS_PLAN_ID = "plus-plan";

export type BillingPeriod = (typeof BILLING_PERIODS)[number];

/** `note` is the monthly equivalent of a yearly price. */
export type PriceWords = { amount: string; note?: string; per?: string };

export const BILLING_PERIOD_PARAM = "period";

export function readBillingPeriod(value: string | string[] | undefined): BillingPeriod {
  return value === "yearly" ? "yearly" : DEFAULT_PERIOD;
}

async function PlusLoginLink({
  billingSwitch,
  className,
  hasChoice,
}: {
  billingSwitch: string;
  className?: string;
  hasChoice: boolean;
}) {
  const t = await getExtracted();
  const locale = await getAppLocale();

  const getHref = (period?: BillingPeriod) =>
    getLoginPath({
      locale,
      next: { pathname: "/subscription", query: period ? { [BILLING_PERIOD_PARAM]: period } : "" },
    });

  if (!hasChoice) {
    return (
      <PendingLink className={className} href={getHref()}>
        {t("Subscribe")}
      </PendingLink>
    );
  }

  return BILLING_PERIODS.map((period) => (
    <Variant as="span" className="contents" key={period} name={billingSwitch} value={period}>
      <PendingLink className={className} href={getHref(period)}>
        {t("Subscribe")}
      </PendingLink>
    </Variant>
  ));
}

export async function PlusAction({
  billingSwitch,
  hasChoice,
  viewerState,
  visitorVariant = "default",
}: {
  billingSwitch: string;
  hasChoice: boolean;
  viewerState: PlusViewerState;
  visitorVariant?: "default" | "outline";
}) {
  const t = await getExtracted();

  if (viewerState.status === "free") {
    return <SubscribeButton billingSwitch={billingSwitch} />;
  }

  if (viewerState.status === "subscribed") {
    return (
      <Link
        className={cn(buttonVariants({ size: "lg", variant: "outline" }), PLUS_CTA_CLASS)}
        href="/subscription"
      >
        {t({
          description: "Button for a subscriber: opens the page where they change or cancel Plus.",
          message: "Manage Plus",
        })}
      </Link>
    );
  }

  return (
    <PlusLoginLink
      billingSwitch={billingSwitch}
      className={cn(
        buttonVariants({
          size: "lg",
          variant: viewerState.status === "visitor" ? visitorVariant : "default",
        }),
        PLUS_CTA_CLASS,
      )}
      hasChoice={hasChoice}
    />
  );
}

function CardPrice({ amount, note, per }: PriceWords) {
  return (
    <>
      <PlanPrice amount={amount} per={per} />
      {note && <p className="text-muted-foreground text-compact">{note}</p>}
    </>
  );
}

export async function PlusPrices({
  billingSwitch,
  monthlyPrice,
  noteClassName,
  price: Price,
  variantClassName,
  yearlyPrice,
}: {
  billingSwitch: string;
  monthlyPrice: PriceInfo | null;
  noteClassName: string;
  price: ComponentType<PriceWords>;
  variantClassName: string;
  yearlyPrice: PriceInfo | null;
}) {
  const t = await getExtracted();
  const locale = await getAppLocale();
  const monthlyEquivalent = getMonthlyEquivalent({ yearlyPrice });

  if (!monthlyPrice) {
    return <p className={noteClassName}>{t("Price shown at checkout")}</p>;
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
      <Variant className={variantClassName} name={billingSwitch} stacked value="monthly">
        {monthly}
      </Variant>

      <Variant className={variantClassName} name={billingSwitch} stacked value="yearly">
        <Price
          amount={formatPrice(yearlyPrice.amount, yearlyPrice.currency, locale)}
          note={t("That’s {amount} a month.", {
            amount: formatPrice(monthlyEquivalent.amount, monthlyEquivalent.currency, locale),
          })}
          per={t("per year")}
        />
      </Variant>
    </div>
  );
}

/** `name` must be unique: the router may keep the pricing and subscription pages in the document together. */
export async function BillingSwitch({
  className,
  defaultPeriod = DEFAULT_PERIOD,
  monthlyPrice,
  name,
  optionClassName,
  yearlyPrice,
}: {
  className: string;
  defaultPeriod?: BillingPeriod;
  monthlyPrice: PriceInfo | null;
  name: string;
  optionClassName?: string;
  yearlyPrice: PriceInfo | null;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const savings = getYearlySavings({ monthlyPrice, yearlyPrice });
  const option = { className: optionClassName, defaultValue: defaultPeriod, name };

  return (
    <VariantSwitch
      aria-label={t("Billing period")}
      className={className}
      defaultValue={defaultPeriod}
      name={name}
      values={BILLING_PERIODS}
    >
      <VariantSwitchOption {...option} value="monthly">
        {t({
          description: "[billing-period] Paying every month, beside “Yearly”.",
          message: "Monthly",
        })}
      </VariantSwitchOption>

      <VariantSwitchOption {...option} value="yearly">
        {t("Yearly")}
        {savings && (
          <span className="font-normal">
            {t("save {amount}", { amount: formatPrice(savings.amount, savings.currency, locale) })}
          </span>
        )}
      </VariantSwitchOption>
    </VariantSwitch>
  );
}

export async function PlusPlan({
  billingSwitch,
  defaultPeriod = DEFAULT_PERIOD,
  monthlyPrice,
  viewerState,
  yearlyPrice,
}: {
  billingSwitch: string;
  defaultPeriod?: BillingPeriod;
  monthlyPrice: PriceInfo | null;
  viewerState: PlusViewerState;
  yearlyPrice: PriceInfo | null;
}) {
  const [t, summaries] = await Promise.all([getExtracted(), getPlanSummaries()]);
  const hasChoice = Boolean(monthlyPrice && yearlyPrice);

  return (
    <section
      aria-labelledby={PLUS_PLAN_ID}
      className={cn(SURFACE_CLASS, PLAN_CARD_CLASS, PLAN_CARD_ROWS_CLASS, "ring-foreground/25")}
    >
      <div className={PLAN_NAME_ROW_CLASS}>
        <h2 className="text-section" id={PLUS_PLAN_ID}>
          {summaries.plus.name}
        </h2>

        {hasChoice && (
          <BillingSwitch
            className={BILLING_SWITCH_CLASS}
            defaultPeriod={defaultPeriod}
            monthlyPrice={monthlyPrice}
            name={billingSwitch}
            optionClassName={BILLING_OPTION_CLASS}
            yearlyPrice={yearlyPrice}
          />
        )}
      </div>

      <div className={PLAN_PRICE_CLASS}>
        <PlusPrices
          billingSwitch={billingSwitch}
          monthlyPrice={monthlyPrice}
          noteClassName="text-muted-foreground text-sm"
          price={CardPrice}
          variantClassName="col-start-1 row-start-1 flex flex-col gap-2"
          yearlyPrice={yearlyPrice}
        />
      </div>

      <div className="mt-5 flex flex-col gap-2.5">
        <PlusAction billingSwitch={billingSwitch} hasChoice={hasChoice} viewerState={viewerState} />
        <p className={PLAN_ACTION_NOTE_CLASS}>
          {t({
            description:
              "Reassurance next to the subscribe button: the learner can cancel whenever they want.",
            message: "Cancel anytime.",
          })}
        </p>
      </div>

      <div className="mt-6 border-t pt-5">
        <PlusBenefits />
      </div>
    </section>
  );
}
