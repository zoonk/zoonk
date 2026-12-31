"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { useNames } from "@/components/people/use-names";
import { type BillMonth, type PeopleBill } from "@/lib/billing";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowPicture,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { FaceStack, PersonFace } from "@zoonk/learn/_components/person-face";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { HistoryIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { OtherLines } from "./bill-lines";
import { useDays } from "./use-days";
import { useMoney } from "./use-money";

type Person = PeopleBill["people"][number];

const AMOUNT_CLASS = "text-foreground min-w-16 justify-end";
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
  const toNames = useNames();
  const toDayCount = useDayCount();

  return (
    <ListRow className="items-center">
      <FaceStack
        className="shrink-0 max-sm:hidden"
        isNamed
        most={3}
        people={people.map((person) => toFacePerson(person))}
        size={FACE}
      />
      <ListRowContent>
        <ListRowTitle>
          {t("{count, plural, one {# person} other {# people}}", { count: people.length })}
        </ListRowTitle>
        <ListRowDescription>{toNames(people.map(({ name }) => name))}</ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>{toDayCount(people[0]?.days ?? 0)}</ListRowTrailing>
      <ListRowTrailing className={AMOUNT_CLASS}>
        {money(people.reduce((sum, { cents }) => sum + cents, 0))}
      </ListRowTrailing>
    </ListRow>
  );
}

function PersonRow({ money, person }: { money: (cents: number) => string; person: Person }) {
  const { toDays } = useDays();
  const toDayCount = useDayCount();

  return (
    <ListRow className="items-center">
      <ListRowPicture className="size-7">
        <PersonFace isNamed person={toFacePerson(person)} size="100cqw" />
      </ListRowPicture>
      <ListRowContent>
        <ListRowTitle>{person.name}</ListRowTitle>
        <ListRowDescription>{toDays(person)}</ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>{toDayCount(person.days)}</ListRowTrailing>
      <ListRowTrailing className={AMOUNT_CLASS}>{money(person.cents)}</ListRowTrailing>
    </ListRow>
  );
}

function useNotes({ closedDays, currency }: BillMonth, bill: PeopleBill | null): string[] {
  const t = useExtracted();
  const { toList } = useDays();
  const money = useMoney(currency);
  const without = toList(closedDays);

  return [
    bill &&
      t({
        description:
          "Under what a company pays for its people. {price} is for one person who's there on all the days of the bill.",
        message: "{price} each for {count, plural, one {# day} other {# days}}",
        values: { count: bill.monthDays, price: money(bill.personCents) },
      }),
    without &&
      t({
        description:
          "On a list of past bills. {days} are days a company's card had failed, which nobody pays for, such as Feb 7 – Feb 9.",
        message: "Except {days}",
        values: { days: without },
      }),
    bill &&
      bill.freeDays > 0 &&
      t({
        description:
          "On what a company pays for its people: nobody pays for a day only one person was there.",
        message:
          "{count, plural, one {# day with one person alone is free} other {# days with one person alone are free}}",
        values: { count: bill.freeDays },
      }),
  ].filter((note) => typeof note === "string");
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
  const notes = useNotes(month, people);
  const whole = people?.people.filter(({ isWhole }) => isWhole) ?? [];

  return (
    <>
      <div className="flex flex-col gap-2">
        <BigQuantity>{money(month.totalCents)}</BigQuantity>
        {notes.map((note) => (
          <span className="text-muted-foreground text-sm" key={note}>
            {note}
          </span>
        ))}
      </div>
      <ListGroup>
        {whole.length > 0 && <WholeRow money={money} people={whole} />}
        {people?.people
          .filter(({ isWhole }) => !isWhole)
          .map((person) => (
            <PersonRow key={person.id} money={money} person={person} />
          ))}
        {people !== null && people.otherCents !== 0 && (
          <ListRow className="items-center">
            <ListRowIcon>
              <HistoryIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "The last row of what each person came to on a past bill: people the company doesn't keep anymore, or days that changed later. The bill itself never changes.",
                  message: "Changed since this bill",
                })}
              </ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className={AMOUNT_CLASS}>{money(people.otherCents)}</ListRowTrailing>
          </ListRow>
        )}
        <OtherLines month={month} />
      </ListGroup>
    </>
  );
}
