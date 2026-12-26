import { type Activity } from "@zoonk/core/requirements/requirement-contract";
import { useExtracted } from "next-intl";

/** Each is one to tick, and a heading over the laws about it. */
export function useWorkWords(): Record<Activity, string> {
  const t = useExtracted();

  return {
    ai: t("AI"),
    alcohol: t("Alcohol"),
    bloodOrGerms: t("Blood and germs"),
    buildingWork: t("Building work"),
    callCenter: t("Call centers"),
    careForPeople: t("Caring for people"),
    chemicals: t("Chemicals"),
    children: t("Schools and childcare"),
    cleaning: t("Cleaning"),
    confinedSpaces: t("Tanks and manholes"),
    dangerousGoods: t("Shipping dangerous goods"),
    electricity: t("Electrical work"),
    food: t("Food"),
    forklifts: t("Forklifts"),
    fuel: t("Fuel and gas"),
    guards: t("Security guards"),
    healthCare: t("Health care"),
    heat: t({
      description: "A kind of work: in a hot kitchen, by an oven or under the sun.",
      message: "Working in the heat",
    }),
    heights: t({
      description: "A kind of work: on ladders, roofs and platforms.",
      message: "Working up high",
    }),
    hotel: t("Hotels"),
    lifting: t({
      description: "A kind of work: moving heavy things by hand.",
      message: "Heavy lifting",
    }),
    machines: t("Machines and tools"),
    moneyOrHomes: t({
      description: "Kinds of work: accounting, lending money and selling homes.",
      message: "Accounts, loans and homes",
    }),
    motorcycleDeliveries: t("Motorcycle deliveries"),
    nightlife: t("Nightclubs and shows"),
    noise: t("Loud noise"),
    office: t("Offices"),
    protectiveEquipment: t({
      description: "Gloves, goggles, helmets and the like that people wear at work.",
      message: "Protective equipment",
    }),
    recruiting: t({
      description: "A kind of work: finding staff for other companies.",
      message: "Recruiting",
    }),
    restaurantOrBar: t("Restaurants and bars"),
    retail: t("Shops"),
    screens: t({
      description: "A kind of work: on a computer for a big part of the day.",
      message: "Computers all day",
    }),
    shelterOrJail: t("Shelters and jails"),
    warehouse: t("Warehouses"),
  };
}

/** Over the list of those words. */
export function useWorkQuestion(): string {
  const t = useExtracted();

  return t({
    description:
      "A question to a company, over a list such as shops, offices, forklifts and food. It ticks some.",
    message: "What do your people do?",
  });
}
