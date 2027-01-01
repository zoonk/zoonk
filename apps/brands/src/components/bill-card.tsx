"use client";

import { useAppLocale } from "@/i18n/use-app-locale";
import { getBrandMonth } from "@zoonk/company-prices/brand-amounts";
import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { BillCount } from "./bill-count";
import { Held } from "./held";

const START = 100;

/** The top of the slider. The field takes more. */
const MOST = 10_000;

/** Tens, then hundreds and so on, so a small company's months aren't all at the slider's start. */
const STOPS = [
  0,
  ...[10, 100, 1000].flatMap((size) => Array.from({ length: 9 }, (_, index) => (index + 1) * size)),
  MOST,
];

export function BillCard() {
  const t = useExtracted("bill");
  const locale = useAppLocale();
  const [completed, setCompleted] = useState(START);
  const month = getBrandMonth(completed);
  const price = (cents: number) => formatPrice(cents, DEFAULT_CURRENCY, locale);

  return (
    <div className="st-card st-plan">
      <div className="brands-counts">
        <BillCount
          cost={(count) => price(getBrandMonth(count).lessons)}
          count={completed}
          name={t({
            description:
              "On an example bill, over a number people can change: lessons people completed this month.",
            message: "Completed lessons",
          })}
          onCount={setCompleted}
          stops={STOPS}
        />
      </div>
      <dl className="brands-lines brands-bill">
        <div>
          <dt>
            {t({
              description: "On an example bill: the company's page itself.",
              message: "Your page",
            })}
          </dt>
          <dd>{price(month.page)}</dd>
        </div>
        <div className="brands-bill-total">
          <dt>
            {t({
              description: "On an example bill, beside the month's total.",
              message: "A month",
            })}
          </dt>
          <dd>
            <Held longest={price(getBrandMonth(MOST).total)}>{price(month.total)}</Held>
          </dd>
        </div>
      </dl>
    </div>
  );
}
