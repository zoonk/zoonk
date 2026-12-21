import { Headline, em } from "@/components/marketing/poster-field";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { getExtracted } from "next-intl/server";
import { getPlanSummaries } from "./pricing-words";

/** Enough of the free month's marks to run past the edge of any screen. */
const ENDLESS_MONTHS = 4;

/** A month as marks, one for each lesson. */
function MonthRow({
  amount,
  endless = false,
  marks,
  name,
}: {
  amount: string;
  endless?: boolean;
  marks: number;
  name: string;
}) {
  return (
    <div>
      <h3>{name}</h3>
      <p aria-hidden="true" className="st-month" data-endless={endless || undefined}>
        {Array.from({ length: marks }, (_, mark) => (
          <i key={mark} />
        ))}
      </p>
      <p className="st-note">{amount}</p>
    </div>
  );
}

/** The one difference that matters between the plans: Free's lessons stop, Plus's leave the page. */
export async function StudioMonth() {
  const [t, summaries] = await Promise.all([getExtracted(), getPlanSummaries()]);
  const lessons = getFreePlanLimits().lessonsPer30Days ?? 0;
  const style: CSSPropertiesWithVariables = { "--month-marks": String(lessons) };

  return (
    <section aria-labelledby="study-more">
      <div className="st-wrap st-room-top">
        <Headline id="study-more">
          {t.rich({
            description:
              "On the Pricing page, over a month of lessons on Free and on Plus. <em> marks the part on its own line.",
            message: "Study as much <em>as you want.</em>",
            values: { em },
          })}
        </Headline>
      </div>

      <div className="st-months" style={style}>
        <MonthRow
          amount={t({
            description:
              "On the Pricing page, under the free plan's month: how many lessons it has.",
            message: "{count, plural, one {# lesson} other {# lessons}} a month",
            values: { count: lessons },
          })}
          marks={lessons}
          name={summaries.free.name}
        />
        <MonthRow
          amount={t({
            description:
              "On the Pricing page, under Plus's month: its lessons have no monthly limit.",
            message: "No monthly limit",
          })}
          endless
          marks={lessons * ENDLESS_MONTHS}
          name={summaries.plus.name}
        />
      </div>
    </section>
  );
}
