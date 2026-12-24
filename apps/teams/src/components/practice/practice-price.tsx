"use client";

import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";

/** About what one costs, for whoever decides who practices. Whoever practices never sees it. */
export function PracticePrice({
  callsOn,
  chatsOn,
  currency: billed,
}: {
  callsOn: boolean;
  chatsOn: boolean;
  currency: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const currency = BILL_CURRENCIES.find((one) => one === billed) ?? "usd";
  const { call, chat } = TEAM_PRICES[currency];

  const prices = {
    call: formatPrice(call, currency, locale),
    chat: formatPrice(chat, currency, locale),
  };

  if (callsOn && chatsOn) {
    return t({
      description: "About what practicing costs a company: by phone, then by chat.",
      message: "About {call} a call, {chat} a chat",
      values: prices,
    });
  }

  if (callsOn) {
    return t({
      description: "About what practicing by phone costs a company.",
      message: "About {call} a call",
      values: { call: prices.call },
    });
  }

  return chatsOn
    ? t({
        description: "About what practicing by chat costs a company.",
        message: "About {chat} a chat",
        values: { chat: prices.chat },
      })
    : t({
        description: "A company turned practice by phone and by chat off.",
        message: "Calls and chats are off",
      });
}
