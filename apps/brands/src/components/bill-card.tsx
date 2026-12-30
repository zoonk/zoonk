"use client";

import { useAppLocale } from "@/i18n/use-app-locale";
import { estimateBrandMonth } from "@zoonk/brand-prices/amounts";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useState } from "react";

const NEW_LESSONS = 20;
const FEWEST_LESSONS = 10;
const MOST_LESSONS = 10_000;

/** The slider's stops: tens, then hundreds, then thousands, so a small company's months aren't all at its start. */
const STOPS = [
  ...[10, 100, 1000].flatMap((size) => Array.from({ length: 9 }, (_, index) => (index + 1) * size)),
  MOST_LESSONS,
];

/** The longest number the field takes: 999,999. */
const MOST_DIGITS = 6;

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
  const [lessons, setLessons] = useState(FEWEST_LESSONS);
  /** What the field holds while someone types in it, empty included. */
  const [typed, setTyped] = useState<string | null>(null);
  const month = estimateBrandMonth({ finishedLessons: lessons, newLessons: NEW_LESSONS });
  const longest = estimateBrandMonth({ finishedLessons: MOST_LESSONS, newLessons: NEW_LESSONS });
  const price = (cents: number) => formatPrice(cents, DEFAULT_CURRENCY, locale);

  const about = (cents: number) =>
    t({
      description: "[price-estimate] An estimated amount on an example bill, such as “About $12”.",
      message: "About {price}",
      values: { price: price(cents) },
    });

  const amount = (count: number) =>
    new Intl.NumberFormat(getFormattingLocale(locale)).format(count);

  const completed = (count: number) =>
    t({
      description:
        "Over a slider on the prices page: how many lessons people complete in a month. {amount} is the same number, written the language's way, in a field to type another.",
      message:
        "{count, plural, one {{amount} completed lesson} other {{amount} completed lessons}}",
      values: { amount: amount(count), count },
    });

  const shown = typed ?? amount(lessons);

  function type(value: string) {
    const digits = value.replaceAll(/\D/gu, "").slice(0, MOST_DIGITS);
    setTyped(digits);

    if (digits) {
      setLessons(Number(digits));
    }
  }

  function slide(stop: number) {
    setTyped(null);
    setLessons(STOPS[stop] ?? FEWEST_LESSONS);
  }

  const field = (
    <input
      autoComplete="off"
      className="brands-count"
      inputMode="numeric"
      onBlur={() => setTyped(null)}
      onChange={(event) => type(event.target.value)}
      onFocus={(event) => event.target.select()}
      // Safari drops the selection when the mouse is let go.
      onMouseUp={(event) => event.preventDefault()}
      size={Math.max(shown.length, 1)}
      type="text"
      value={shown}
    />
  );

  return (
    <div className="st-card st-plan">
      <div className="st-pn" data-markdown="skip">
        <h2>
          <Held
            longest={
              <BigQuantity figure={<span className="brands-count">{amount(MOST_LESSONS)}</span>}>
                {completed(MOST_LESSONS)}
              </BigQuantity>
            }
          >
            <label>
              <BigQuantity figure={field}>{completed(lessons)}</BigQuantity>
            </label>
          </Held>
        </h2>
      </div>
      <input
        aria-label={t({
          description: "Names the slider that changes an example month's bill, for screen readers.",
          message: "Lessons completed in a month",
        })}
        aria-valuetext={completed(lessons)}
        className="st-range"
        max={STOPS.length - 1}
        min={0}
        onChange={(event) => slide(event.target.valueAsNumber)}
        type="range"
        value={Math.max(
          STOPS.findLastIndex((stop) => stop <= lessons),
          0,
        )}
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
              description: "On an example bill: lessons people completed this month.",
              message: "Completed lessons",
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
