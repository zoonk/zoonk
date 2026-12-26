"use client";

import { type Offer } from "@/lib/billing";
import { useExtracted } from "next-intl";
import { useMoney } from "./use-money";

/** One person alone is free, and from the second on everybody counts. */
const SMALLEST_TEAM = 2;

/** Everybody the first bill is for: whoever got a yes comes in the moment the plan starts. */
export function countOnPlan(
  { people, waiting }: Pick<Offer, "people" | "waiting">,
  added = 0,
): number {
  return Math.max(people + waiting + added, SMALLEST_TEAM);
}

function toMonth(people: number, cents: number): number {
  return people < SMALLEST_TEAM ? 0 : people * cents;
}

/** What more people add to a bill. Null for whoever has no plan yet, or a contract. */
export function useAddedPrice(offer: Offer | null, added: number): string | null {
  const money = useMoney(offer?.currency ?? "usd");

  if (!offer?.cardCents || added < 1) {
    return null;
  }

  const { cardCents, people } = offer;
  return money(toMonth(people + added, cardCents) - toMonth(people, cardCents));
}

/** What a team costs, said before anybody in it hears of a course. Null with a contract, whose price is its own. */
export function useTeamPrice(offer: Offer | null, people: number): string | null {
  const t = useExtracted();
  const money = useMoney(offer?.currency ?? "usd");

  if (!offer || offer.isContract || people < SMALLEST_TEAM) {
    return null;
  }

  return t({
    description:
      "Before a small company sends a link to its group chat. {count} counts whoever reads it too, and {price} is for all of them for a month.",
    message:
      "{count, plural, one {# person} other {# people}}, counting you: {price} a month, plus new lessons and practice.",
    values: { count: people, price: money(people * (offer.cardCents ?? offer.personCents)) },
  });
}
