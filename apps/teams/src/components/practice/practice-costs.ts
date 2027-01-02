"use client";

import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";

/** A page is played against itself eight times before anybody gets it, and more when it's close. */
const TEST_CHATS = 8;

/** About what each costs a company, for whoever runs its training. Whoever practices never sees it. */
export function usePracticeCosts(billed: string): { call: string; chat: string; test: string } {
  const t = useExtracted();
  const locale = useAppLocale();
  const currency = BILL_CURRENCIES.find((one) => one === billed) ?? "usd";
  const { call, chat } = TEAM_PRICES[currency];

  const about = (cents: number) =>
    t({
      description:
        "[price-estimate] Beside a button that writes lessons. {price} is a price, such as $1.20.",
      message: "About {price}",
      values: { price: formatPrice(cents, currency, locale) },
    });

  return { call: about(call), chat: about(chat), test: about(chat * TEST_CHATS) };
}
