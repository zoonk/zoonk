import { useAppLocale } from "@/i18n/use-app-locale";
import { useBrandPriceLines } from "@zoonk/brand-prices/price-lines";
import { em } from "@zoonk/ui/components/poster-field";
import { PlanLines, PlanPrice, SitePrices } from "@zoonk/ui/components/site-prices";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { BillCard } from "./bill-card";
import { WEBSITE_AGAIN_ID } from "./section-ids";
import { StartLink } from "./start-link";

function PriceCard() {
  const t = useExtracted();
  const { ai, lesson, month } = useBrandPriceLines(useAppLocale());

  const included = [
    t({
      description:
        "On the prices card, what a company's plan buys first: the company pays for the lessons, so its customers don't.",
      message: "Lessons your customers don’t pay for",
    }),
    t({
      description: "On the prices card, what a company gets: no limit on learners.",
      message: "As many people as you like",
    }),
    t({
      description: "On the prices card, what a company gets.",
      message: "Courses from your website and docs",
    }),
    t({
      description: "On the prices card, what a company gets to see about its learners.",
      message: "Names, emails, questions and progress",
    }),
    t({
      description:
        "On the prices card, what a company gets: its own AI, such as Claude or ChatGPT, can write lessons and change its page.",
      message: "Lessons and changes from your own AI",
    }),
    t({
      description: "On the prices card, what a company gets: its page in the languages it picks.",
      message: "Any of {count} languages",
      values: { count: String(SUPPORTED_LOCALES.length) },
    }),
  ];

  return (
    <div className="st-card st-plan">
      <PlanPrice amount={month.price} per={month.per} />
      <dl className="brands-lines">
        {[lesson, ai].map((line) => (
          <div key={line.name}>
            <dt>{line.name}</dt>
            <dd>{line.price}</dd>
            <dd className="brands-note">{line.note}</dd>
          </div>
        ))}
      </dl>
      <StartLink id={WEBSITE_AGAIN_ID}>
        {t({
          description:
            "[begin] The button that reads the website a company typed, the first step to its academy.",
          id: "startAcademy",
          message: "Start",
        })}
      </StartLink>
      <PlanLines lines={included} />
    </div>
  );
}

/** What a page costs, beside a month's bill to try. `first` is the prices page's own first screen. */
export function Prices({ first = false }: { first?: boolean }) {
  const t = useExtracted();

  return (
    <SitePrices
      first={first}
      title={t.rich({
        description:
          "Over what a company pays: mostly when people finish lessons. <em> marks the part on its own line.",
        message: "Pay as <em>they learn.</em>",
        values: { em },
      })}
    >
      <div className="brands-plans">
        <PriceCard />
        <BillCard />
      </div>
    </SitePrices>
  );
}
