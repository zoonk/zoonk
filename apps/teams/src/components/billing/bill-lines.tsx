"use client";

import { GivenMenuSpace } from "@/components/given/given-menu";
import { type Bill, type BillMonth } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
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
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { buttonVariants } from "@zoonk/ui/components/button";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { DownloadIcon, SparklesIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useMoney } from "./use-money";

/** The running month's two lines. Each opens what it's made of. */
export function MonthLines({ company, month }: { company: string; month: BillMonth }) {
  const t = useExtracted();
  const money = useMoney(month.currency);
  const { ai, people, personCents } = month;

  return (
    <ListGroup>
      <ListRowLink href={getCompanyPath(company, "/people")}>
        <ListRowIcon>
          <UsersIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {t("{count, plural, one {# person} other {# people}}", { count: people.count })}
          </ListRowTitle>
          {personCents !== null && (
            <ListRowDescription>
              {t({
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
          <ListRowTitle>{t("New lessons and practice")}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>{money(ai.cents)}</ListRowTrailing>
      </ListRowLink>
    </ListGroup>
  );
}

function PastBill({ month, page }: { month: BillMonth; page?: string }) {
  const t = useExtracted();
  const money = useMoney(month.currency);
  const day = useFormatMomentDate();

  const name = t({
    description: "The first and last day of a company's month, on a list of its bills.",
    message: "{from} – {to}",
    values: { from: day(month.startsAt), to: day(new Date(month.endsAt.getTime() - MS_PER_DAY)) },
  });

  return (
    <ListRow className="items-center">
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {t("{count, plural, one {# person} other {# people}}", { count: month.people.count })}
      </ListRowTrailing>
      <ListRowTrailing className="hidden min-w-28 justify-end sm:flex">
        {t({
          description: "On a list of past bills. {price} is the part of the bill that was for AI.",
          message: "{price} of AI",
          values: { price: money(month.ai.cents) },
        })}
      </ListRowTrailing>
      <ListRowTrailing className="text-foreground min-w-16 justify-end">
        {money(month.totalCents)}
      </ListRowTrailing>
      {page ? (
        <a
          aria-label={t("Open the bill of {dates}", { dates: name })}
          className={buttonVariants({ edge: "end", size: "icon-sm", variant: "ghost" })}
          href={page}
          rel="noreferrer"
          target="_blank"
        >
          <DownloadIcon aria-hidden="true" />
        </a>
      ) : (
        <GivenMenuSpace />
      )}
    </ListRow>
  );
}

export function PastBills({
  bills,
  pages,
}: {
  bills: Bill["bills"];
  /** Stripe's own page of each, by our month. */
  pages: ReadonlyMap<string, string>;
}) {
  return (
    <ListGroup>
      {bills.map((month) => (
        <PastBill key={month.id} month={month} page={pages.get(month.id)} />
      ))}
    </ListGroup>
  );
}
