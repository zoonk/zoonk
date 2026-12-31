"use client";

import { GivenMenuSpace } from "@/components/given/given-menu";
import { type Bill, type BillMonth } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { type BillPage } from "@zoonk/core/teams/money/change-plan";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { DownloadIcon, SparklesIcon, TriangleAlertIcon, UsersIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useMoney } from "./use-money";

/** Who it's for, and what each one's days came to. */
function getPeopleHref(company: string, { firstDay }: BillMonth) {
  return getCompanyPath(company, `/settings/billing/${toIsoDay(firstDay)}`);
}

export function MonthLines({ company, month }: { company: string; month: BillMonth }) {
  const t = useExtracted();
  const money = useMoney(month.currency);
  const { ai, closedDays, people, personCents } = month;
  const without = useDays().toList(closedDays);

  return (
    <ListGroup>
      <ListRowLink
        href={
          personCents === null ? getCompanyPath(company, "/people") : getPeopleHref(company, month)
        }
      >
        <ListRowIcon>
          <UsersIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {t("{count, plural, one {# person} other {# people}}", { count: people.count })}
          </ListRowTitle>
          {personCents !== null && (
            <ListRowDescription>
              {without
                ? t({
                    description:
                      "Under “148 people” on a company's bill. {price} is for one person for a month, and {days} are days its card had failed, which nobody pays for, such as Feb 7 – Feb 9.",
                    message: "{price} each, by the day, except {days}",
                    values: { days: without, price: money(personCents) },
                  })
                : t({
                    description:
                      "Under “148 people” on a company's bill. {price} is for one person for a month. Somebody who came or left in the middle of it pays for their days.",
                    message: "{price} each, by the day",
                    values: { price: money(personCents) },
                  })}
            </ListRowDescription>
          )}
        </ListRowContent>
        <ListRowTrailing>{personCents !== null && money(people.cents)}</ListRowTrailing>
      </ListRowLink>
      <ListRowLink href={getCompanyPath(company, "/settings/ai")}>
        <ListRowIcon>
          <SparklesIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("New content and practice")}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>{money(ai.cents)}</ListRowTrailing>
      </ListRowLink>
    </ListGroup>
  );
}

type Days = { firstDay: Date; lastDay: Date };

export function useDays() {
  const t = useExtracted();
  const day = useFormatIsoDate();
  const format = useFormatter();

  const toDays = ({ firstDay, lastDay }: Days) =>
    firstDay.getTime() === lastDay.getTime()
      ? day(toIsoDay(firstDay))
      : t({
          description: "The first and last day of a company's month, on a list of its bills.",
          message: "{from} – {to}",
          values: { from: day(toIsoDay(firstDay)), to: day(toIsoDay(lastDay)) },
        });

  return {
    toDays,
    /** Null when nothing was closed. */
    toList: (closed: readonly Days[]) =>
      closed.length > 0 ? format.list(closed.map((days) => toDays(days))) : null,
  };
}

function PastBill({
  company,
  hasAiColumn,
  month,
  pages,
}: {
  company: string;
  hasAiColumn: boolean;
  month: BillMonth;
  pages: readonly BillPage[];
}) {
  const t = useExtracted();
  const money = useMoney(month.currency);
  const { ai, closedDays, fixedCents, people, personCents, totalCents } = month;
  const hasParts = fixedCents > 0 && totalCents > fixedCents;

  const { toDays, toList } = useDays();
  const name = toDays(month);
  const without = toList(closedDays);

  const peopleWords = t("{count, plural, one {# person} other {# people}}", {
    count: people.count,
  });

  return (
    <ListRow className="items-center">
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        {without && (
          <ListRowDescription>
            {t({
              description:
                "On a list of past bills. {days} are days a company's card had failed, which nobody pays for, such as Feb 7 – Feb 9.",
              message: "Except {days}",
              values: { days: without },
            })}
          </ListRowDescription>
        )}
        {month.isUnpaid && (
          <ListRowDescription className="text-warning-text flex items-center gap-1.5">
            <TriangleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
            {t({
              description:
                "On a list of a company's bills, under one whose card was refused. A button beside it pays it.",
              message: "Not paid",
            })}
          </ListRowDescription>
        )}
        {hasParts && (
          <ListRowDescription>
            {t({
              description:
                "On a list of past bills. {fixed} is the price that was agreed, and {price} is what AI added to it.",
              message: "{fixed} agreed, {price} of AI",
              values: { fixed: money(fixedCents), price: money(ai.owedCents) },
            })}
          </ListRowDescription>
        )}
      </ListRowContent>
      <ListRowTrailing>
        {personCents === null ? (
          peopleWords
        ) : (
          <LearnLink
            className="hover:text-foreground hit-area relative underline underline-offset-4"
            href={getPeopleHref(company, month)}
          >
            {peopleWords}
          </LearnLink>
        )}
      </ListRowTrailing>
      {/* A bill of an agreed price keeps the column's room, so everything lines up. */}
      {hasAiColumn && (
        <ListRowTrailing className="hidden min-w-28 justify-end sm:flex sm:empty:flex">
          {fixedCents === 0 &&
            t({
              description:
                "On a list of past bills. {price} is the part of the bill that was for AI.",
              message: "{price} of AI",
              values: { price: money(ai.owedCents) },
            })}
        </ListRowTrailing>
      )}
      <ListRowTrailing className="text-foreground min-w-16 justify-end">
        {money(totalCents)}
      </ListRowTrailing>
      <BillPages isUnpaid={month.isUnpaid} money={money} name={name} pages={pages} />
      {pages.length === 0 && <GivenMenuSpace />}
    </ListRow>
  );
}

/** A month that's on two invoices has a page for each, and what a card refused comes first. */
function BillPages({
  isUnpaid,
  money,
  name,
  pages,
}: {
  isUnpaid: boolean;
  money: (cents: number) => string;
  name: string;
  pages: readonly BillPage[];
}) {
  const t = useExtracted();

  return pages.map(({ amountCents, isDue, url }, index) => {
    // Only a price tells two of one month apart, so it's said to whoever can't see which is which.
    const price = pages.length > 1 ? `, ${money(amountCents)}` : "";

    return isUnpaid && isDue && index === 0 ? (
      <a
        aria-label={`${t("Pay the bill of {dates}", { dates: name })}${price}`}
        className={buttonVariants({ size: "sm" })}
        href={url}
        key={url}
        rel="noreferrer"
        target="_blank"
      >
        {t({
          description:
            "[pay-bill] A button on a company's bill whose card was refused. It opens Stripe's page.",
          id: "payBill",
          message: "Pay",
        })}
      </a>
    ) : (
      <a
        aria-label={`${t("Open the bill of {dates}", { dates: name })}${price}`}
        className={buttonVariants({ edge: "end", size: "icon-sm", variant: "ghost" })}
        href={url}
        key={url}
        rel="noreferrer"
        target="_blank"
      >
        <DownloadIcon aria-hidden="true" />
      </a>
    );
  });
}

/** Money that came for days no bill has yet, on the day it came. */
function Received({ payment }: { payment: Bill["received"][number] }) {
  const t = useExtracted();
  const day = useFormatIsoDate();
  const { cents, currency, paidOn, startsOn } = payment;
  const money = useMoney(currency);

  return (
    <ListRow className="items-center">
      <ListRowContent>
        <ListRowTitle>
          {t({
            description:
              "On a list of a company's bills: money we received. {day} is a day, such as Jan 5.",
            message: "Paid {day}",
            values: { day: day(toIsoDay(paidOn)) },
          })}
        </ListRowTitle>
        {startsOn && (
          <ListRowDescription>
            {t({
              description:
                "Under “Paid Jan 5” on a list of a company's bills: the plan it paid for hasn't started. {day} is its first day, such as Feb 1.",
              message: "For the plan from {day}",
              values: { day: day(toIsoDay(startsOn)) },
            })}
          </ListRowDescription>
        )}
      </ListRowContent>
      <ListRowTrailing className="text-foreground min-w-16 justify-end">
        {money(cents)}
      </ListRowTrailing>
      <GivenMenuSpace />
    </ListRow>
  );
}

export function PastBills({
  bills,
  company,
  pages,
  received,
}: {
  company: string;
  bills: Bill["bills"];
  pages: ReadonlyMap<string, readonly BillPage[]>;
  received: Bill["received"];
}) {
  const hasAiColumn = bills.some(({ fixedCents }) => fixedCents === 0);

  const rows = [
    ...received.map((payment) => ({ month: null, on: payment.paidOn, payment })),
    ...bills.map((month) => ({ month, on: month.firstDay, payment: null })),
  ].toSorted((a, b) => Number(b.on) - Number(a.on));

  return (
    <ListGroup>
      {rows.map(({ month, payment }) =>
        payment ? (
          <Received key={payment.id} payment={payment} />
        ) : (
          <PastBill
            company={company}
            hasAiColumn={hasAiColumn}
            key={month.id}
            month={month}
            pages={pages.get(month.id) ?? []}
          />
        ),
      )}
    </ListGroup>
  );
}
