import { useAppLocale } from "@/i18n/use-app-locale";
import { useBrandPriceLines } from "@zoonk/company-prices/brand-price-lines";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { BillCard } from "./bill-card";
import { WEBSITE_AGAIN_ID } from "./section-ids";
import { StartLink } from "./start-link";

/** “$49” or “49 $”: a longer one, such as “US$ 49”, leaves no room for the word beside it. */
const SHORT_PRICE = 4;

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
      <p className="st-price" data-long={month.price.length > SHORT_PRICE || undefined}>
        <span className="st-price-amount">
          <b>{month.price}</b>
        </span>
        <span className="st-price-per">{month.per}</span>
      </p>
      <dl className="st-plan-lines">
        {[lesson, ai].map((line) => (
          <div key={line.name}>
            <dt>{line.name}</dt>
            <dd>{line.price}</dd>
            <dd className="st-plan-note">{line.note}</dd>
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
      <ul className="st-plan-inc">
        {included.map((line) => (
          <li className="flex gap-3" key={line}>
            <CheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What a page costs, beside a month's bill to try. `first` is the prices page's own first screen. */
export function Prices({ first = false }: { first?: boolean }) {
  const t = useExtracted();

  return (
    <Field first={first} tone="peach">
      <div className="st-wrap st-room">
        <Headline
          as={first ? "h1" : "h2"}
          className="text-center"
          size={first ? "wide" : "section"}
        >
          {t.rich({
            description:
              "Over what a company pays: mostly when people finish lessons. <em> marks the part on its own line.",
            message: "Pay as <em>they learn.</em>",
            values: { em },
          })}
        </Headline>
        <div className="st-two-plans">
          <PriceCard />
          <BillCard />
        </div>
      </div>
    </Field>
  );
}
