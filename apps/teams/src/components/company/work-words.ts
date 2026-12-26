import { type KindOfWork } from "@zoonk/core/requirements/requirement-contract";
import { useExtracted } from "next-intl";

const COUNTRIES_IN_FEET = new Set(["US"]);

/** Each starts a line of its own, or is read inside one, after others. `country` says how heights are told. */
export function useWorkWords({
  country,
  place = "alone",
}: { country?: string; place?: "alone" | "inside" } = {}): Record<KindOfWork, string> {
  const t = useExtracted();
  const isInFeet = country !== undefined && COUNTRIES_IN_FEET.has(country);

  return {
    callCenter: t("{place, select, inside {a call center} other {A call center}}", { place }),
    construction: t("{place, select, inside {construction} other {Construction}}", { place }),
    consumerFinance: t(
      "{place, select, inside {loans, taxes or other finance for people} other {Loans, taxes or other finance for people}}",
      { place },
    ),
    foodService: t(
      "{place, select, inside {making or serving food} other {Making or serving food}}",
      { place },
    ),
    forklifts: t("{place, select, inside {forklifts} other {Forklifts}}", { place }),
    healthCare: t("{place, select, inside {health care} other {Health care}}", { place }),
    heights: isInFeet
      ? t("{place, select, inside {work more than 6 feet up} other {Work more than 6 feet up}}", {
          place,
        })
      : t(
          "{place, select, inside {work more than 2 meters up} other {Work more than 2 meters up}}",
          { place },
        ),
    machines: t("{place, select, inside {machines} other {Machines}}", { place }),
    office: t("{place, select, inside {an office} other {An office}}", { place }),
    protectiveEquipment: t(
      "{place, select, inside {protective equipment} other {Protective equipment}}",
      { place },
    ),
    restaurantOrBar: t(
      "{place, select, inside {a restaurant or bar} other {A restaurant or bar}}",
      { place },
    ),
    retail: t("{place, select, inside {shops} other {Shops}}", { place }),
    selfServiceStore: t(
      "{place, select, inside {a self-service store with checkouts} other {A self-service store with checkouts}}",
      { place },
    ),
  };
}

/** Over the list of those words. */
export function useWorkQuestion(): string {
  const t = useExtracted();

  return t({
    description: "A question to a company, over a list such as shops, machines and forklifts.",
    message: "Which of these do you have?",
  });
}
