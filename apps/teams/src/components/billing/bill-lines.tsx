"use client";

import { type Bill, type BillMonth } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import {
  BookOpenIcon,
  CircleHelpIcon,
  FileTextIcon,
  type LucideIcon,
  MessageCircleIcon,
  PhoneIcon,
  SparklesIcon,
  TriangleAlertIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useKindNames } from "./kind-names";
import { useDays } from "./use-days";
import { useMoney } from "./use-money";

const AMOUNT_CLASS = "text-foreground";

/** A bill's own page: whom it's for, and what each part came to. */
function getBillHref(company: string, { firstDay }: Pick<BillMonth, "firstDay">) {
  return getCompanyPath(company, `/settings/billing/${toIsoDay(firstDay)}`);
}

const KINDS = [
  ["newLesson", BookOpenIcon],
  ["call", PhoneIcon],
  ["chat", MessageCircleIcon],
  ["help", CircleHelpIcon],
] as const;

function AmountRow({
  amount,
  icon: Icon,
  name,
}: {
  amount: string;
  icon: LucideIcon;
  name: string;
}) {
  return (
    <ListRow>
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className={AMOUNT_CLASS}>{amount}</ListRowTrailing>
    </ListRow>
  );
}

/**
 * What a month has beside its people, each with what it adds to the total. By kind only when all of the AI is on the
 * bill: part of it may be inside a price that was agreed.
 */
export function OtherLines({ month }: { month: BillMonth }) {
  const t = useExtracted();
  const names = useKindNames();
  const money = useMoney(month.currency);
  const { ai, fixedCents } = month;
  const byKind = ai.owedCents === ai.cents ? ai.kinds : null;

  return (
    <>
      {fixedCents > 0 && (
        <AmountRow
          amount={money(fixedCents)}
          icon={FileTextIcon}
          name={t({
            description: "On a bill: the price a company agreed on with us, for everybody.",
            message: "The price you agreed on",
          })}
        />
      )}
      {byKind &&
        KINDS.map(([kind, icon]) => {
          const cents = byKind[kind];

          return cents ? (
            <AmountRow amount={money(cents)} icon={icon} key={kind} name={names[kind]} />
          ) : null;
        })}
      {!byKind && ai.owedCents > 0 && (
        <AmountRow
          amount={money(ai.owedCents)}
          icon={SparklesIcon}
          name={t("New content and practice")}
        />
      )}
    </>
  );
}

export function MonthLines({ company, month }: { company: string; month: BillMonth }) {
  const t = useExtracted();
  const money = useMoney(month.currency);
  const { people, personCents } = month;

  return (
    <ListGroup>
      <ListRowLink
        href={
          personCents === null ? getCompanyPath(company, "/people") : getBillHref(company, month)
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
              {t({
                description:
                  "Under “148 people” on a company's bill. {price} is for one person for a month. Somebody who came or left in the middle of it pays for their days.",
                message: "{price} each, by the day",
                values: { price: money(personCents) },
              })}
            </ListRowDescription>
          )}
        </ListRowContent>
        {personCents !== null && (
          <ListRowTrailing className={AMOUNT_CLASS}>{money(people.cents)}</ListRowTrailing>
        )}
      </ListRowLink>
      <OtherLines month={month} />
    </ListGroup>
  );
}

function PastBill({ company, month }: { company: string; month: BillMonth }) {
  const t = useExtracted();
  const money = useMoney(month.currency);
  const { toDays } = useDays();

  return (
    <ListRowLink href={getBillHref(company, month)}>
      <ListRowContent>
        <ListRowTitle>{toDays(month)}</ListRowTitle>
        {month.isUnpaid && (
          <ListRowDescription className="text-warning-text flex items-center gap-1.5">
            <TriangleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
            {t({
              description:
                "On a list of a company's bills, under one whose card was refused. Its own page pays it.",
              message: "Not paid",
            })}
          </ListRowDescription>
        )}
      </ListRowContent>
      <ListRowTrailing className={AMOUNT_CLASS}>{money(month.totalCents)}</ListRowTrailing>
    </ListRowLink>
  );
}

/** Money that came for days no bill has yet, on the day it came. */
function Received({ payment }: { payment: Bill["received"][number] }) {
  const t = useExtracted();
  const day = useFormatIsoDate();
  const { cents, currency, paidOn, startsOn } = payment;
  const money = useMoney(currency);

  return (
    <ListRow>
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
      <ListRowTrailing className={AMOUNT_CLASS}>{money(cents)}</ListRowTrailing>
      <ListRowChevronSpace />
    </ListRow>
  );
}

export function PastBills({
  bills,
  company,
  received,
}: {
  bills: Bill["bills"];
  company: string;
  received: Bill["received"];
}) {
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
          <PastBill company={company} key={month.id} month={month} />
        ),
      )}
    </ListGroup>
  );
}
