import { getStartHref } from "@/lib/start-path";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import { TEAM_PRICES, toBillCents } from "@zoonk/company-prices/team-amounts";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { em } from "@zoonk/ui/components/poster-field";
import { SitePrice, SitePriceLines, SitePricesField } from "@zoonk/ui/components/site-prices";
import { formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { MonthCard } from "./month-card";

/** “$5” or “£4”: a longer one, such as “R$19”, leaves no room for the words beside it. */
const SHORT_PRICE = 3;

const PICTURE_SIZE = 112;

function PriceCard({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const about = useEstimatedPrice(locale, currency);
  const { call, chat, lesson, person } = TEAM_PRICES[currency];
  const amount = formatPrice(person, currency, locale);

  const lines = [
    {
      name: t({
        description: "On the prices of AI: a lesson that exists costs nothing to give.",
        message: "A lesson already on Zoonk",
      }),
      note: t({
        description:
          "Under “A lesson already on Zoonk”, which costs nothing: the courses a law asks for are written too.",
        message: "Mandatory courses included.",
      }),
      price: formatPrice(0, currency, locale),
    },
    {
      name: t({
        description: "On the prices of AI: a lesson nobody has asked for before, which AI writes.",
        message: "A new lesson",
      }),
      note: t({
        description: "Under the price of a new lesson.",
        message: "You pay once, however many people take it.",
      }),
      price: about(lesson),
    },
    {
      name: t({
        description:
          "On the prices of AI: a phone call with an AI customer, to practice a hard conversation.",
        message: "A practice call",
      }),
      note: t({ description: "Under the price of a practice call.", message: "For 4 minutes." }),
      price: about(call),
    },
    {
      name: t({
        description: "On the prices of AI: practicing a hard conversation by message.",
        message: "A practice chat",
      }),
      price: about(chat),
    },
    {
      name: t({
        description:
          "On the prices of AI: somebody asks for help with what's on a lesson's screen.",
        message: "A question in a lesson",
      }),
      note: t({
        description:
          "Under the last of three prices: a practice call, a practice chat and a question.",
        message: "You can turn off calls, chats and questions.",
      }),
      price: t({
        description:
          "Beside “A question in a lesson”. {price} is a very small amount, such as $0.01.",
        message: "Under {price}",
        values: { price: formatPrice(toBillCents({ currency, usdCents: 1 }), currency, locale) },
      }),
    },
  ];

  return (
    <div className="st-card st-plan">
      <SitePrice
        isLong={amount.length > SHORT_PRICE}
        per={t({
          description: "Beside a price in large type, such as $5.",
          message: "a month for each person. New lessons and practice cost extra",
        })}
      >
        <b>{amount}</b>
      </SitePrice>
      <SitePriceLines lines={lines} />
      <a className="st-button" href={getStartHref({ locale })}>
        {t({
          description: "The button on the prices card. It starts before any account or card.",
          message: "Start free",
        })}
      </a>
    </div>
  );
}

/** What each person gets, each as its picture. */
function Included() {
  const t = useExtracted();

  const things: { name: string; picture: StickerName }[] = [
    {
      name: t({
        description: "On the prices, what a company gets.",
        message: "Every Zoonk course, on any subject",
      }),
      picture: "bookshelf",
    },
    {
      name: t({
        description: "On the prices, what a company gets: the training a law asks for.",
        message: "Every mandatory course we’ve written",
      }),
      picture: "balance scale",
    },
    {
      name: t({
        description:
          "On the prices, what a company gets: hard conversations to practice with an AI.",
        message: "Practice calls and chats",
      }),
      picture: "telephone",
    },
    {
      name: t({
        description:
          "On the prices, what a company gets: an AI it already uses, such as Claude, can write its courses.",
        message: "Courses your own AI writes",
      }),
      picture: "robot",
    },
    {
      name: t({
        description: "On the prices, what a company gets: a record it can show an inspector.",
        message: "Who finished, with proof",
      }),
      picture: "certificate",
    },
    {
      name: t({
        description: "On the prices, what a company gets.",
        message: "A monthly limit on new lessons and practice",
      }),
      picture: "piggy bank",
    },
  ];

  return (
    <ul className="teams-included">
      {things.map(({ name, picture }) => (
        <li className="st-card" key={name}>
          <LessonPicture loading="lazy" picture={getSticker(picture)} size={PICTURE_SIZE} />
          {name}
        </li>
      ))}
    </ul>
  );
}

/** `first` is the prices page's own first screen. */
export function Prices({ currency, first = false }: { currency: BillCurrency; first?: boolean }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <SitePricesField
      first={first}
      headline={t.rich({
        description:
          "Over the prices: one person alone tries it for free, and a team pays for each person. {price} is a price, such as $5. <em> marks the part on its own line.",
        message: "Start free. <em>{price} a person when your team joins.</em>",
        values: { em, price: formatPrice(TEAM_PRICES[currency].person, currency, locale) },
      })}
    >
      <div className="st-two-plans teams-plans">
        <PriceCard currency={currency} />
        <MonthCard currency={currency} />
        <Included />
      </div>
    </SitePricesField>
  );
}
