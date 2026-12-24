"use client";

import { type Offer } from "@/lib/billing";
import { useMoney } from "./use-money";

/** One person alone is free, and from the second on everybody counts. */
function toMonth(people: number, cents: number): number {
  return people > 1 ? people * cents : 0;
}

/** What so many more people add to a month paid by card. Null for whoever pays nothing, or has a contract. */
export function useAddedPrice(offer: Offer | null, added: number): string | null {
  const money = useMoney(offer?.currency ?? "usd");

  if (!offer?.cardCents || added < 1) {
    return null;
  }

  const { cardCents, people } = offer;
  return money(toMonth(people + added, cardCents) - toMonth(people, cardCents));
}
