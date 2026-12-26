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
    accountsOrHomes: t(
      "{place, select, inside {accounting, tax advice or selling homes} other {Accounting, tax advice or selling homes}}",
      { place },
    ),
    alcohol: t(
      "{place, select, inside {alcohol, served or sold} other {Alcohol, served or sold}}",
      { place },
    ),
    callCenter: t("{place, select, inside {a call center} other {A call center}}", { place }),
    chemicals: t(
      "{place, select, inside {strong cleaners, paint or other chemicals} other {Strong cleaners, paint or other chemicals}}",
      { place },
    ),
    children: t("{place, select, inside {a school or daycare} other {A school or daycare}}", {
      place,
    }),
    cleaning: t(
      "{place, select, inside {cleaning or guarding for other companies} other {Cleaning or guarding for other companies}}",
      { place },
    ),
    construction: t("{place, select, inside {construction} other {Construction}}", { place }),
    consumerFinance: t(
      "{place, select, inside {loans, taxes or other finance for people} other {Loans, taxes or other finance for people}}",
      { place },
    ),
    dangerousGoods: t(
      "{place, select, inside {shipping batteries, paint or other dangerous goods} other {Shipping batteries, paint or other dangerous goods}}",
      { place },
    ),
    electricity: t("{place, select, inside {electrical work} other {Electrical work}}", { place }),
    foodService: t(
      "{place, select, inside {making or serving food} other {Making or serving food}}",
      { place },
    ),
    forklifts: t("{place, select, inside {forklifts} other {Forklifts}}", { place }),
    fuel: t("{place, select, inside {fuel or gas kept there} other {Fuel or gas kept there}}", {
      place,
    }),
    healthCare: t("{place, select, inside {health care} other {Health care}}", { place }),
    heat: t("{place, select, inside {work in the heat} other {Work in the heat}}", { place }),
    heights: isInFeet
      ? t("{place, select, inside {work more than 6 feet up} other {Work more than 6 feet up}}", {
          place,
        })
      : t(
          "{place, select, inside {work more than 2 meters up} other {Work more than 2 meters up}}",
          { place },
        ),
    hotel: t("{place, select, inside {a hotel or motel} other {A hotel or motel}}", { place }),
    lifting: t(
      "{place, select, inside {heavy things moved by hand} other {Heavy things moved by hand}}",
      { place },
    ),
    machines: t("{place, select, inside {machines} other {Machines}}", { place }),
    nightlife: t(
      "{place, select, inside {a nightclub or shows with drinks} other {A nightclub or shows with drinks}}",
      { place },
    ),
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
    warehouse: t("{place, select, inside {a warehouse} other {A warehouse}}", { place }),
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
