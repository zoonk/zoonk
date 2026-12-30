"use client";

import { useAppLocale } from "@/i18n/use-app-locale";
import { estimateBrandMonth } from "@zoonk/brand-prices/amounts";
import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { BillCount } from "./bill-count";
import { Held } from "./held";

/** Three people three lessons in: 10 completed, and 5 written, since two are always written ahead. */
const START = { completed: 10, written: 5 };

/** Ones, then tens and so on, so a small company's months aren't all at a slider's start. */
function getStops(sizes: number[]): number[] {
  return sizes.flatMap((size) => Array.from({ length: 9 }, (_, index) => (index + 1) * size));
}

/** The top of each slider. A field takes more. */
const MOST = { completed: 10_000, written: 1000 };
const COMPLETED_STOPS = [...getStops([10, 100, 1000]), MOST.completed];
const WRITTEN_STOPS = [0, ...getStops([1, 10, 100]), MOST.written];

export function BillCard() {
  const t = useExtracted("bill");
  const locale = useAppLocale();
  const [completed, setCompleted] = useState(START.completed);
  const [written, setWritten] = useState(START.written);
  const month = estimateBrandMonth({ finishedLessons: completed, newLessons: written });

  const longest = estimateBrandMonth({ finishedLessons: MOST.completed, newLessons: MOST.written });

  const price = (cents: number) => formatPrice(cents, DEFAULT_CURRENCY, locale);

  const about = (cents: number) =>
    t({
      description: "[price-estimate] An estimated amount on an example bill, such as “About $12”.",
      message: "About {price}",
      values: { price: price(cents) },
    });

  return (
    <div className="st-card st-plan">
      <div className="brands-counts">
        <BillCount
          cost={(count) =>
            price(estimateBrandMonth({ finishedLessons: count, newLessons: 0 }).lessons)
          }
          count={completed}
          name={t({
            description:
              "On an example bill, over a number people can change: lessons people completed this month.",
            message: "Completed lessons",
          })}
          onCount={setCompleted}
          stops={COMPLETED_STOPS}
        />
        <BillCount
          cost={(count) => {
            const { ai } = estimateBrandMonth({ finishedLessons: 0, newLessons: count });
            return ai > 0 ? about(ai) : price(ai);
          }}
          count={written}
          name={t({
            description:
              "On an example bill, over a number people can change: the month's new lessons, which AI writes. “We” is Zoonk: a lesson the company's own AI writes has no such cost.",
            message: "New lessons we write",
          })}
          onCount={setWritten}
          stops={WRITTEN_STOPS}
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
            <Held longest={about(longest.total)}>
              {month.ai > 0 ? about(month.total) : price(month.total)}
            </Held>
          </dd>
        </div>
      </dl>
    </div>
  );
}
