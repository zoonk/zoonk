import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import { useBrandPriceLines } from "@zoonk/brand-prices/price-lines";
import { type CompanyMonth } from "@zoonk/core/brands/billing/bill-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted, useFormatter } from "next-intl";
import { PriceRows } from "./price-rows";
import { usePrice } from "./use-price";

/** What the running month adds up to, line by line. */
export function MonthLines({ month }: { month: CompanyMonth }) {
  const t = useExtracted();
  const price = usePrice();
  const lines = useBrandPriceLines(useAppLocale());

  return (
    <PriceRows
      rows={[
        { amount: price(month.subscriptionCents), name: lines.month.name },
        {
          amount: price(month.lessonCents),
          name: lines.lesson.name,
          note: t("{count} × {price}", {
            count: String(month.finishedLessons),
            price: price(BRAND_PRICES.finishedLesson),
          }),
        },
        {
          amount: price(month.aiCents),
          name: lines.ai.name,
          note: t("{count, plural, =0 {# new lessons} one {# new lesson} other {# new lessons}}", {
            count: month.newLessons,
          }),
        },
      ]}
    />
  );
}

/** The month so far, against its limit when there is one. */
export function MonthTotal({ month }: { month: CompanyMonth }) {
  const t = useExtracted();
  const format = useFormatter();
  const price = usePrice();
  const { limitCents, limitReached, startsAt, totalCents } = month;

  const since = format.dateTime(new Date(startsAt), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

  return (
    <div className="flex flex-col gap-1">
      <BigQuantity>{price(totalCents)}</BigQuantity>
      <span className="text-muted-foreground text-sm">
        {limitCents === null
          ? t("since {date}", { date: since })
          : t("of {limit} since {date}", { date: since, limit: price(limitCents) })}
      </span>
      {limitCents !== null && (
        <Meter className="mt-3 h-2">
          <MeterFill
            className={limitReached ? "bg-warning" : undefined}
            share={totalCents / limitCents}
          />
        </Meter>
      )}
      {limitReached && (
        <p className="pt-2 text-sm">
          {t(
            "New lessons use each learner’s own plan until the limit goes up or a new month starts.",
          )}
        </p>
      )}
    </div>
  );
}
