"use client";

import { MonthLines, PastBills } from "@/components/billing/bill-lines";
import { MonthTotal } from "@/components/billing/month-total";
import { type BillMonth } from "@/lib/billing";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { CircleXIcon, CreditCardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ADDRESS, toId } from "./team-day";
import { Row, TeamChildPage } from "./team-frame";
import { useBillCurrency } from "./team-local";
import { VICTOR } from "./team-people";

/** A month starts on the day the company paid, and both of its days count. */
const MONTHS = [
  { calls: 0, chats: 0, days: ["2026-09-12", "2026-10-11"], lessons: 0, people: 12 },
  { calls: 12, chats: 40, days: ["2026-10-12", "2026-11-11"], lessons: 18, people: 48 },
  { calls: 96, chats: 310, days: ["2026-11-12", "2026-12-11"], lessons: 64, people: 148 },
  { calls: 41, chats: 150, days: ["2026-12-12", "2027-01-11"], lessons: 42, people: 148 },
] as const;

function toMonth(
  { calls, chats, days, lessons, people }: (typeof MONTHS)[number],
  currency: BillCurrency,
): BillMonth {
  const prices = TEAM_PRICES[currency];
  const [from, to] = days;
  const ai = lessons * prices.lesson + calls * prices.call + chats * prices.chat;

  return {
    ai: { cents: ai, kinds: null, owedCents: ai },
    closedDays: [],
    currency,
    firstDay: new Date(from),
    fixedCents: 0,
    id: toId(Date.parse(from)),
    isUnpaid: false,
    lastDay: new Date(to),
    people: { cents: people * prices.person, count: people },
    personCents: prices.person,
    totalCents: people * prices.person + ai,
  };
}

const PAGES = new Map(
  MONTHS.map(({ days: [from] }) => [
    toId(Date.parse(from)),
    [{ amountCents: 0, isDue: false, url: "#" }],
  ]),
);

export function BillingPage() {
  const t = useExtracted("teamDemo");
  const currency = useBillCurrency();
  const [month, ...bills] = MONTHS.map((each) => toMonth(each, currency)).toReversed();

  return (
    <TeamChildPage at="settings" back={t("Settings")} person={VICTOR} title={t("Plan and bills")}>
      <div className="flex flex-col gap-10">
        {month && (
          <>
            <MonthTotal
              cents={month.totalCents}
              currency={month.currency}
              startsOn={month.firstDay}
            />
            <MonthLines company={ADDRESS} month={month} />
          </>
        )}
        <PageSection>
          <PageSectionTitle>{t("Bills")}</PageSectionTitle>
          <PastBills bills={bills} company={ADDRESS} pages={PAGES} received={[]} />
        </PageSection>
        <ListGroup>
          <Row icon={CreditCardIcon} opens>
            {t("Card and billing details")}
          </Row>
          <Row icon={CircleXIcon} opens>
            {t("Cancel the plan")}
          </Row>
        </ListGroup>
      </div>
    </TeamChildPage>
  );
}
