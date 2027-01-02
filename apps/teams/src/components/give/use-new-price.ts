import { useAddedPrice, useTeamPrice } from "@/components/billing/use-price";
import { type Offer } from "@/lib/billing";
import { useExtracted } from "next-intl";

/** What new people add to the bill, or what all of them cost where there's no plan yet. Null with a contract. */
export function useNewPrice(offer: Offer | null, people: number): string | null {
  const t = useExtracted();
  const added = useAddedPrice(offer, people);
  const whole = useTeamPrice(offer, people + 1);

  if (offer?.isPaying === false) {
    return people > 0 ? whole : null;
  }

  return added === null
    ? null
    : t({
        description:
          "Beside a button that gives a course to people who aren't at the company yet: what they add to its bill. {price} is a price, such as $10.",
        message: "{price} more a month",
        values: { price: added },
      });
}
