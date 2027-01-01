import { useAppLocale } from "@/i18n/use-app-locale";
import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import { useBrandPriceLines, useEstimatedPrice } from "@zoonk/brand-prices/price-lines";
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
  const locale = useAppLocale();
  const estimate = useEstimatedPrice(locale);
  const { lesson, month } = useBrandPriceLines(locale);

  const draft = {
    name: t({
      description:
        "On a company's prices: what it pays for each lesson Zoonk's AI writes. One it makes itself or with its own AI costs nothing. A phone has room for about 24 letters, as in “Cada aula da nossa IA”.",
      message: "Each lesson our AI writes",
    }),
    note: t({
      description:
        "Under the price of each lesson our AI writes. It says two things that price depends on: the price above is for a lesson made from the company's documents, and {price}, such as “About $0.20”, is for one made from a video. The AI starts only once somebody has seen the price and pressed.",
      message: "From your docs. {price} from a video. You see the price before it starts",
      values: { price: estimate(BRAND_PRICES.draftFromRecordingAi) },
    }),
    price: estimate(BRAND_PRICES.draftFromMaterialAi),
  };

  const included = [
    t({
      description:
        "On the prices card, what a company's plan has: no limit on its lessons or on who opens them.",
      message: "As many lessons and people as you like",
    }),
    t({
      description:
        "On the prices card: whoever learns on a company's page never pays and needs no account.",
      message: "People pay nothing and need no account",
    }),
    t({
      description:
        "On the prices card, what a company sees about each of its lessons: how many people opened it, got to each screen and went on to its product.",
      message: "Where people stop, and what they ask for",
    }),
    t({
      description:
        "On the prices card, what a company sees about the people who agreed to share that with it.",
      message: "Names and emails of people who share them",
    }),
    t({
      description:
        "On the prices card, what a company gets: its own AI, such as Claude or ChatGPT, can make lessons and change its page.",
      message: "Lessons and changes from your own AI",
    }),
    t({
      description:
        "On the prices card, what a company's page and lessons are drawn in: its own colors and typeface, from its website.",
      message: "Your own colors and typeface",
    }),
    t({
      description:
        "On the prices card, what a company can do with its lessons: play them inside pages of its own website.",
      message: "Lessons inside your own website",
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
      <dl className="brands-lines">
        {[lesson, draft].map((line) => (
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
            "[begin] The button that reads the website a company typed, the first step to its page.",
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
        <div className="brands-plans">
          <PriceCard />
          <BillCard />
        </div>
      </div>
    </Field>
  );
}
