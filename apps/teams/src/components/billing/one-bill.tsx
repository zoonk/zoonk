"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { type BillMonth, type PeopleBill } from "@/lib/billing";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowPicture,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { FaceStack, PersonFace } from "@zoonk/learn/_components/person-face";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { CalendarOffIcon, GiftIcon, HistoryIcon, UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ValueRow } from "../settings/value-row";
import { OtherLines } from "./bill-lines";
import { useDays } from "./use-days";
import { useMoney } from "./use-money";

type Person = PeopleBill["people"][number];

const AMOUNT_CLASS = "text-foreground min-w-14 text-end";
const FACE = 28;

export function BillDays({ month }: { month: Pick<BillMonth, "firstDay" | "lastDay"> }) {
  return useDays().toDays(month);
}

function useDayCount() {
  const t = useExtracted();
  return (days: number) => t("{days, plural, one {# day} other {# days}}", { days });
}

/** Everybody who was there on each day of it, in one row: they pay the same. */
function WholeRow({ money, people }: { money: (cents: number) => string; people: Person[] }) {
  const t = useExtracted();
  const toDayCount = useDayCount();

  return (
    <ListRow className="items-center">
      <FaceStack
        className="shrink-0"
        most={3}
        people={people.map((person) => toFacePerson(person))}
        size={FACE}
      />
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>
            {t("{count, plural, one {# person} other {# people}}", { count: people.length })}
          </ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          {toDayCount(people[0]?.days ?? 0)}
          <span className={AMOUNT_CLASS}>
            {money(people.reduce((sum, { cents }) => sum + cents, 0))}
          </span>
        </ListRowTrailing>
      </ListRowBody>
    </ListRow>
  );
}

/** Somebody who came or left in the middle of it, with the days they were there. */
function PersonRow({ money, person }: { money: (cents: number) => string; person: Person }) {
  const { toDays } = useDays();

  return (
    <ListRow className="items-center">
      <ListRowPicture className="size-7">
        <PersonFace isNamed person={toFacePerson(person)} size="100cqw" />
      </ListRowPicture>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{person.name}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          {toDays(person)}
          <span className={AMOUNT_CLASS}>{money(person.cents)}</span>
        </ListRowTrailing>
      </ListRowBody>
    </ListRow>
  );
}

/** What one person costs on it, and the days nobody pays for. */
function HowItCounts({
  bill,
  month: { closedDays, currency },
}: {
  bill: PeopleBill | null;
  month: BillMonth;
}) {
  const t = useExtracted();
  const { toList } = useDays();
  const toDayCount = useDayCount();
  const money = useMoney(currency);
  const closed = toList(closedDays);
  const freeDays = bill?.freeDays ?? 0;

  return (
    (bill || closed) && (
      <ListGroup>
        {bill && (
          <ValueRow
            icon={UserRoundIcon}
            name={t({
              description:
                "On a bill, beside a price: what one person costs who's there on all of its days. {days} is how many, such as “31 days”.",
              message: "One person, {days}",
              values: { days: toDayCount(bill.monthDays) },
            })}
          >
            {money(bill.personCents)}
          </ValueRow>
        )}
        {closed && (
          <ValueRow
            icon={CalendarOffIcon}
            name={t({
              description:
                "On a bill, beside days a company's card had failed, such as Feb 7 – Feb 9. Nobody pays for them.",
              message: "Days you didn’t pay for",
            })}
          >
            {closed}
          </ValueRow>
        )}
        {freeDays > 0 && (
          <ValueRow
            icon={GiftIcon}
            name={t({
              description:
                "On a bill, beside how many days: nobody pays for a day only one person was at the company.",
              message: "One person alone, free",
            })}
          >
            {toDayCount(freeDays)}
          </ValueRow>
        )}
      </ListGroup>
    )
  );
}

/** Every row adds up to the amount over them, which is the bill's own. */
export function OneBill({
  month,
  people,
}: {
  month: BillMonth;
  /** Null when its price isn't for each person. */
  people: PeopleBill | null;
}) {
  const t = useExtracted();
  const money = useMoney(month.currency);
  const whole = people?.people.filter(({ isWhole }) => isWhole) ?? [];

  return (
    <>
      <BigQuantity>{money(month.totalCents)}</BigQuantity>
      <ListGroup>
        {whole.length > 0 && <WholeRow money={money} people={whole} />}
        {people?.people
          .filter(({ isWhole }) => !isWhole)
          .map((person) => (
            <PersonRow key={person.id} money={money} person={person} />
          ))}
        {people !== null && people.otherCents !== 0 && (
          <ValueRow
            icon={HistoryIcon}
            isStrong
            name={t({
              description:
                "The last row of what each person came to on a past bill: people the company doesn't keep anymore, or days that changed later. The bill itself never changes.",
              message: "Changed since this bill",
            })}
          >
            {money(people.otherCents)}
          </ValueRow>
        )}
        <OtherLines month={month} />
      </ListGroup>
      <HowItCounts bill={people} month={month} />
    </>
  );
}
