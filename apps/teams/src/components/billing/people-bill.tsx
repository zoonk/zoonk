"use client";

import { useNames } from "@/components/people/list-notes";
import { type PeopleBill as Bill } from "@/lib/billing";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { HistoryIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useDays } from "./bill-lines";
import { useMoney } from "./use-money";

type Person = Bill["people"][number];

const AMOUNT = "text-foreground min-w-16 justify-end";

/** Everybody who was there on each day of it, in one row: they pay the same. */
function WholeRow({ money, people }: { money: (cents: number) => string; people: Person[] }) {
  const t = useExtracted();
  const toNames = useNames();

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <UsersIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {t("{count, plural, one {# person} other {# people}}", { count: people.length })}
        </ListRowTitle>
        <ListRowDescription>{toNames(people.map(({ name }) => name))}</ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>
        {t("{days, plural, one {# day} other {# days}}", { days: people[0]?.days ?? 0 })}
      </ListRowTrailing>
      <ListRowTrailing className={AMOUNT}>
        {money(people.reduce((sum, { cents }) => sum + cents, 0))}
      </ListRowTrailing>
    </ListRow>
  );
}

function PersonRow({ money, person }: { money: (cents: number) => string; person: Person }) {
  const t = useExtracted();
  const { toDays } = useDays();

  return (
    <ListRow className="items-center">
      <ListRowLeading>
        <PersonAvatar person={person} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{person.name}</ListRowTitle>
        <ListRowDescription>{toDays(person)}</ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>
        {t("{days, plural, one {# day} other {# days}}", { days: person.days })}
      </ListRowTrailing>
      <ListRowTrailing className={AMOUNT}>{money(person.cents)}</ListRowTrailing>
    </ListRow>
  );
}

/** Every row adds up to the amount over them, which is the bill's own. */
export function PeopleBill({ bill }: { bill: Bill }) {
  const t = useExtracted();
  const money = useMoney(bill.currency);
  const { toDays, toList } = useDays();
  const { cents, closedDays, freeDays, monthDays, otherCents, people, personCents } = bill;
  const whole = people.filter(({ isWhole }) => isWhole);
  const without = toList(closedDays);

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-1">
        <BigQuantity>{money(cents)}</BigQuantity>
        <span className="text-muted-foreground text-sm">
          {t({
            description:
              "Under what a company pays for its people. {dates} are the days of the bill, such as Dec 1 – Dec 31, and {price} is for one person who's there on all of them.",
            message: "{dates}, {price} each for {count, plural, one {# day} other {# days}}",
            values: { count: monthDays, dates: toDays(bill), price: money(personCents) },
          })}
        </span>
        {without && (
          <span className="text-muted-foreground text-sm">
            {t({
              description:
                "On a list of past bills. {days} are days a company's card had failed, which nobody pays for, such as Feb 7 – Feb 9.",
              message: "Except {days}",
              values: { days: without },
            })}
          </span>
        )}
        {freeDays > 0 && (
          <span className="text-muted-foreground text-sm">
            {t({
              description:
                "On what a company pays for its people: nobody pays for a day only one person was there.",
              message:
                "{count, plural, one {# day with one person alone is free} other {# days with one person alone are free}}",
              values: { count: freeDays },
            })}
          </span>
        )}
      </div>
      <ListGroup>
        {whole.length > 0 && <WholeRow money={money} people={whole} />}
        {people
          .filter(({ isWhole }) => !isWhole)
          .map((person) => (
            <PersonRow key={person.id} money={money} person={person} />
          ))}
        {otherCents !== 0 && (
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
            <ListRowTrailing className={AMOUNT}>{money(otherCents)}</ListRowTrailing>
          </ListRow>
        )}
      </ListGroup>
    </div>
  );
}
