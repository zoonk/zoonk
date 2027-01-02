"use client";

import { type Bill, type BillMonth } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import {
  BookOpenIcon,
  CircleHelpIcon,
  FileTextIcon,
  MessageCircleIcon,
  PhoneIcon,
  SparklesIcon,
  TriangleAlertIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { ValueRow } from "../settings/value-row";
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
        <ValueRow
          icon={FileTextIcon}
          isStrong
          name={t({
            description: "On a bill: the price a company agreed on with us, for everybody.",
            message: "The price you agreed on",
          })}
        >
          {money(fixedCents)}
        </ValueRow>
      )}
      {byKind &&
        KINDS.map(([kind, icon]) => {
          const cents = byKind[kind];

          return cents ? (
            <ValueRow icon={icon} isStrong key={kind} name={names[kind]}>
              {money(cents)}
            </ValueRow>
          ) : null;
        })}
      {!byKind && ai.owedCents > 0 && (
        <ValueRow icon={SparklesIcon} isStrong name={t("New content and practice")}>
          {money(ai.owedCents)}
        </ValueRow>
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
      <ValueRow
        icon={UsersIcon}
        isStrong
        name={t("{count, plural, one {# person} other {# people}}", { count: people.count })}
        open={{
          href:
            personCents === null ? getCompanyPath(company, "/people") : getBillHref(company, month),
        }}
      >
        {personCents !== null && money(people.cents)}
      </ValueRow>
      <OtherLines month={month} />
    </ListGroup>
  );
}

function PastBill({ company, month }: { company: string; month: BillMonth }) {
  const t = useExtracted();
  const money = useMoney(month.currency);
  const { toDays } = useDays();

  return (
    <ValueRow isStrong name={toDays(month)} open={{ href: getBillHref(company, month) }}>
      {month.isUnpaid && (
        <span className="text-warning-text flex items-center gap-1.5 font-sans">
          <TriangleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
          {t({
            description:
              "On a list of a company's bills, beside one whose card was refused. Its own page pays it.",
            message: "Not paid",
          })}
        </span>
      )}
      {money(month.totalCents)}
    </ValueRow>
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
          {startsOn
            ? t({
                description:
                  "On a list of a company's bills: money we received for a plan that hasn't started. {day} is the day it came, such as Jan 5, and {start} the plan's first day, such as Feb 1.",
                message: "Paid {day}, from {start}",
                values: { day: day(toIsoDay(paidOn)), start: day(toIsoDay(startsOn)) },
              })
            : t({
                description:
                  "On a list of a company's bills: money we received. {day} is a day, such as Jan 5.",
                message: "Paid {day}",
                values: { day: day(toIsoDay(paidOn)) },
              })}
        </ListRowTitle>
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
