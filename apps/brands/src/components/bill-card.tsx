"use client";

import { useAppLocale } from "@/i18n/use-app-locale";
import { estimateBrandMonth } from "@zoonk/brand-prices/amounts";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useState } from "react";

const NEW_LESSONS = 20;
const LESSONS = { max: 3000, min: 100, start: 500, step: 100 };

/**
 * What the slider changes, in the room its longest value takes: that one is in the same cell,
 * unseen, so the text wraps the same way at every value and nothing moves under the finger.
 */
function Held({ children, longest }: { children: React.ReactNode; longest: React.ReactNode }) {
  return (
    <span className="brands-held">
      <span>{children}</span>
      <span aria-hidden="true">{longest}</span>
    </span>
  );
}

export function BillCard() {
  const t = useExtracted("bill");
  const locale = useAppLocale();
  const [lessons, setLessons] = useState(LESSONS.start);
  const month = estimateBrandMonth({ finishedLessons: lessons, newLessons: NEW_LESSONS });
  const longest = estimateBrandMonth({ finishedLessons: LESSONS.max, newLessons: NEW_LESSONS });
  const price = (cents: number) => formatPrice(cents, DEFAULT_CURRENCY, locale);

  const about = (cents: number) =>
    t({
      description: "[price-estimate] An estimated amount on an example bill, such as “About $12”.",
      message: "About {price}",
      values: { price: price(cents) },
    });

  const finished = (count: number) =>
    t({
      description:
        "Over a slider on the prices page: how many lessons people finish in a month. {amount} is the same number, written the language's way.",
      message: "{count, plural, one {{amount} finished lesson} other {{amount} finished lessons}}",
      values: { amount: new Intl.NumberFormat(getFormattingLocale(locale)).format(count), count },
    });

  return (
    <div className="st-card st-plan">
      <div className="st-pn">
        <h2>
          <Held longest={<BigQuantity>{finished(LESSONS.max)}</BigQuantity>}>
            <BigQuantity>{finished(lessons)}</BigQuantity>
          </Held>
        </h2>
      </div>
      <input
        aria-label={t({
          description: "Names the slider that changes an example month's bill, for screen readers.",
          message: "Lessons finished in a month",
        })}
        aria-valuetext={finished(lessons)}
        className="st-range"
        max={LESSONS.max}
        min={LESSONS.min}
        onChange={(event) => setLessons(event.target.valueAsNumber)}
        step={LESSONS.step}
        type="range"
        value={lessons}
      />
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
        <div>
          <dt>
            {t({
              description: "On an example bill: lessons people finished this month.",
              message: "Finished lessons",
            })}
          </dt>
          <dd>
            <Held longest={price(longest.lessons)}>{price(month.lessons)}</Held>
          </dd>
        </div>
        <div>
          <dt>
            {t({
              description:
                "On an example bill: the AI that wrote the month's new lessons. “We” is Zoonk: a lesson the company's own AI writes has no such cost. {count} is always 20.",
              message: "AI, for {count, plural, one {# lesson} other {# lessons}} we write",
              values: { count: NEW_LESSONS },
            })}
          </dt>
          <dd>{about(month.ai)}</dd>
        </div>
        <div className="brands-bill-total">
          <dt>
            {t({
              description: "On an example bill, beside the month's total.",
              message: "A month",
            })}
          </dt>
          <dd>
            <Held longest={about(longest.total)}>{about(month.total)}</Held>
          </dd>
        </div>
      </dl>
    </div>
  );
}
