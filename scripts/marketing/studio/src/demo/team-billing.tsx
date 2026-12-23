"use client";

import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { formatPrice } from "@zoonk/utils/currency";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { DownloadIcon, SparklesIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PageHead, Row, TeamPage, VICTOR } from "./team-frame";

/** Where most readers of each language pay. */
const BILL_CURRENCY: Partial<Record<SupportedLocale, BillCurrency>> = {
  de: "eur",
  es: "mxn",
  fr: "eur",
  it: "eur",
  pt: "brl",
};

const UNIT = 100;

/** This month's use, and what the two before it came to, counted in what one person costs. */
const BILL = { calls: 41, chats: 150, lessons: 42, people: 148 };
const EARLIER = { december: 189.8, november: 43.2 };

function useBillPrice() {
  const locale = useAppLocale();
  const currency = BILL_CURRENCY[locale] ?? "usd";

  return {
    prices: TEAM_PRICES[currency],
    write: (cents: number) => formatPrice(Math.round(cents / UNIT) * UNIT, currency, locale),
    writeExact: (cents: number) => formatPrice(cents, currency, locale),
  };
}

function PastBill({
  children,
  people,
  total,
}: {
  children: string;
  people: string;
  total: string;
}) {
  return (
    <Row
      tail={
        <span className="flex items-center gap-4 self-center font-mono text-xs">
          <span className="text-muted-foreground">{people}</span>
          <span className="min-w-12 text-right">{total}</span>
          <DownloadIcon aria-hidden="true" className="text-muted-foreground size-4" />
        </span>
      }
    >
      {children}
    </Row>
  );
}

export function BillingPage() {
  const t = useExtracted("teamDemo");
  const { prices, write, writeExact } = useBillPrice();
  const people = BILL.people * prices.person;
  const ai = BILL.lessons * prices.lesson + BILL.calls * prices.call + BILL.chats * prices.chat;

  return (
    <TeamPage current="more" person={VICTOR}>
      <PageHead back={t("Settings")}>{t("Plan and bills")}</PageHead>
      <span className="flex flex-col gap-1">
        <BigQuantity>{write(people + ai)}</BigQuantity>
        <span className="text-muted-foreground text-sm">{t("so far in January")}</span>
      </span>
      <ListGroup>
        <Row
          end={write(people)}
          icon={UsersIcon}
          sub={t("{price} each", { price: writeExact(prices.person) })}
        >
          {t("{count} people", { count: String(BILL.people) })}
        </Row>
        <Row
          end={write(ai)}
          icon={SparklesIcon}
          sub={t("{lessons} new lessons, {calls} practice calls, and chats", {
            calls: String(BILL.calls),
            lessons: String(BILL.lessons),
          })}
        >
          {t("The AI they used")}
        </Row>
      </ListGroup>
      <PageSection>
        <PageSectionTitle>{t("Bills")}</PageSectionTitle>
        <ListGroup>
          <PastBill
            people={t("{count} people", { count: "148" })}
            total={write(EARLIER.december * prices.person)}
          >
            {t("December")}
          </PastBill>
          <PastBill
            people={t("{count} people", { count: "48" })}
            total={write(EARLIER.november * prices.person)}
          >
            {t("November")}
          </PastBill>
          <PastBill people={t("Just {name}", { name: "Maya" })} total={write(0)}>
            {t("October")}
          </PastBill>
        </ListGroup>
      </PageSection>
    </TeamPage>
  );
}
