import { type Activity } from "@zoonk/core/requirements/requirement-contract";
import { useExtracted } from "next-intl";

type Place = "alone" | "inside";

function useWorkplaceWords(place: Place) {
  const t = useExtracted();

  return {
    callCenter: t("{place, select, inside {a call center} other {A call center}}", { place }),
    children: t(
      "{place, select, inside {a school, a daycare or a place where children play} other {A school, a daycare or a place where children play}}",
      { place },
    ),
    healthCare: t(
      "{place, select, inside {a clinic, dentist, pharmacy, lab or care home} other {A clinic, dentist, pharmacy, lab or care home}}",
      { place },
    ),
    hotel: t(
      "{place, select, inside {a hotel, a motel or homes rented by the night} other {A hotel, a motel or homes rented by the night}}",
      { place },
    ),
    nightlife: t(
      "{place, select, inside {a nightclub, or shows with drinks} other {A nightclub, or shows with drinks}}",
      { place },
    ),
    office: t("{place, select, inside {an office} other {An office}}", { place }),
    restaurantOrBar: t(
      "{place, select, inside {a restaurant or bar} other {A restaurant or bar}}",
      { place },
    ),
    retail: t(
      "{place, select, inside {a shop, cleaning or guarding it too} other {A shop, cleaning or guarding it too}}",
      { place },
    ),
    selfServiceStore: t(
      "{place, select, inside {a self-service store with checkouts} other {A self-service store with checkouts}}",
      { place },
    ),
    shelterOrJail: t(
      "{place, select, inside {a homeless shelter, a jail or drug treatment} other {A homeless shelter, a jail or drug treatment}}",
      { place },
    ),
    warehouse: t(
      "{place, select, inside {a warehouse or a delivery hub} other {A warehouse or a delivery hub}}",
      { place },
    ),
  } satisfies Partial<Record<Activity, string>>;
}

function useTaskWords(place: Place) {
  const t = useExtracted();

  return {
    accountsOrHomes: t(
      "{place, select, inside {accounting, tax advice or selling homes} other {Accounting, tax advice or selling homes}}",
      { place },
    ),
    alcohol: t(
      "{place, select, inside {serving or selling alcohol, or checking age for it} other {Serving or selling alcohol, or checking age for it}}",
      { place },
    ),
    animalsOrWaste: t(
      "{place, select, inside {handling animals, waste or sewage} other {Handling animals, waste or sewage}}",
      { place },
    ),
    buildingWork: t(
      "{place, select, inside {building, repairing, painting or maintaining buildings} other {Building, repairing, painting or maintaining buildings}}",
      { place },
    ),
    careForPeople: t(
      "{place, select, inside {caring for people: washing, dressing or moving them} other {Caring for people: washing, dressing or moving them}}",
      { place },
    ),
    chemicals: t(
      "{place, select, inside {using strong cleaners, paint or other chemicals} other {Using strong cleaners, paint or other chemicals}}",
      { place },
    ),
    cleansBuildings: t(
      "{place, select, inside {cleaning other companies’ buildings} other {Cleaning other companies’ buildings}}",
      { place },
    ),
    confinedSpaces: t(
      "{place, select, inside {going into tanks, silos or manholes} other {Going into tanks, silos or manholes}}",
      { place },
    ),
    consumerFinance: t(
      "{place, select, inside {loans, taxes or other finance for people} other {Loans, taxes or other finance for people}}",
      { place },
    ),
    couldFall: t(
      "{place, select, inside {climbing or working where they could fall: ladders, roofs, platforms} other {Climbing or working where they could fall: ladders, roofs, platforms}}",
      { place },
    ),
    dailyScreens: t(
      "{place, select, inside {working on a screen every day, for an hour or more at a time} other {Working on a screen every day, for an hour or more at a time}}",
      { place },
    ),
    dangerousGoods: t(
      "{place, select, inside {shipping batteries, paint or other dangerous goods} other {Shipping batteries, paint or other dangerous goods}}",
      { place },
    ),
    electricity: t("{place, select, inside {electrical work} other {Electrical work}}", { place }),
    flammables: t(
      "{place, select, inside {handling things that burn easily: fuel, solvents, gas} other {Handling things that burn easily: fuel, solvents, gas}}",
      { place },
    ),
    food: t(
      "{place, select, inside {making, serving, displaying or storing food} other {Making, serving, displaying or storing food}}",
      { place },
    ),
    forklifts: t("{place, select, inside {driving forklifts} other {Driving forklifts}}", {
      place,
    }),
    fuel: t(
      "{place, select, inside {working where fuel or gas is kept} other {Working where fuel or gas is kept}}",
      { place },
    ),
    guards: t(
      "{place, select, inside {guarding a place, at the door too} other {Guarding a place, at the door too}}",
      { place },
    ),
    heat: t(
      "{place, select, inside {working in the heat, a hot kitchen too} other {Working in the heat, a hot kitchen too}}",
      { place },
    ),
    heightsOver2Meters: t(
      "{place, select, inside {working more than 2 meters up} other {Working more than 2 meters up}}",
      { place },
    ),
    lifting: t(
      "{place, select, inside {moving heavy things by hand} other {Moving heavy things by hand}}",
      { place },
    ),
    longScreenDays: t(
      "{place, select, inside {working on a screen for more than 4 hours in a row, every day} other {Working on a screen for more than 4 hours in a row, every day}}",
      { place },
    ),
    loudNoise: t(
      "{place, select, inside {working in loud noise: 85 decibels, or having to raise their voice} other {Working in loud noise: 85 decibels, or having to raise their voice}}",
      { place },
    ),
    machines: t(
      "{place, select, inside {cleaning or repairing machines, or running them} other {Cleaning or repairing machines, or running them}}",
      { place },
    ),
    motorcycleDeliveries: t(
      "{place, select, inside {delivering by motorcycle} other {Delivering by motorcycle}}",
      { place },
    ),
    oldBuildings: t(
      "{place, select, inside {drilling, cutting or repairing a building from before 2000} other {Drilling, cutting or repairing a building from before 2000}}",
      { place },
    ),
    openFood: t(
      "{place, select, inside {touching unpacked food such as meat, fish, milk, ice cream or salads} other {Touching unpacked food such as meat, fish, milk, ice cream or salads}}",
      { place },
    ),
    protectiveEquipment: t(
      "{place, select, inside {wearing gloves, goggles, a mask or other protection} other {Wearing gloves, goggles, a mask or other protection}}",
      { place },
    ),
    recruitsForOthers: t(
      "{place, select, inside {finding staff for other companies} other {Finding staff for other companies}}",
      { place },
    ),
    respirators: t("{place, select, inside {wearing a respirator} other {Wearing a respirator}}", {
      place,
    }),
    screens: t(
      "{place, select, inside {working on a computer for a big part of the day} other {Working on a computer for a big part of the day}}",
      { place },
    ),
    tonsOfChemicals: t(
      "{place, select, inside {working beside tons of dangerous chemicals, such as ammonia for cold storage} other {Working beside tons of dangerous chemicals, such as ammonia for cold storage}}",
      { place },
    ),
    tools: t(
      "{place, select, inside {using tools: knives, drills, ladders or a hoist} other {Using tools: knives, drills, ladders or a hoist}}",
      { place },
    ),
    touchesBlood: t(
      "{place, select, inside {work where they could touch blood: cleaning it up, first aid, needles} other {Work where they could touch blood: cleaning it up, first aid, needles}}",
      { place },
    ),
    usesAi: t(
      "{place, select, inside {using AI, such as ChatGPT} other {Using AI, such as ChatGPT}}",
      { place },
    ),
    vibration: t(
      "{place, select, inside {using tools or vehicles that shake them: drills, grinders, mowers} other {Using tools or vehicles that shake them: drills, grinders, mowers}}",
      { place },
    ),
  } satisfies Partial<Record<Activity, string>>;
}

/** Each starts a line of its own, or is read inside one, after others. */
export function useWorkWords({ place = "alone" }: { place?: Place } = {}): Record<
  Activity,
  string
> {
  return { ...useWorkplaceWords(place), ...useTaskWords(place) };
}

/** Over the list of those words. */
export function useWorkQuestion(): string {
  const t = useExtracted();

  return t({
    description:
      "A question to a company, over a list such as a shop, a warehouse, driving forklifts and making food.",
    message: "Where do your people work, and what do they do?",
  });
}
