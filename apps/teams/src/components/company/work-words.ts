"use client";

import { type KindOfWork } from "@zoonk/core/requirements/requirement-contract";
import { useExtracted } from "next-intl";

/** What people do at a company, which decides the laws and the examples it gets. */
export function useWorkWords(): Record<KindOfWork, string> {
  const t = useExtracted("companyWork");

  return {
    callCenter: t("A call center"),
    construction: t("Construction"),
    consumerFinance: t("Loans, taxes or other finance for people"),
    foodService: t("Making or serving food"),
    forklifts: t("Forklifts"),
    healthCare: t("Health care"),
    heights: t("Work more than 2 meters up"),
    machines: t("Machines"),
    office: t("An office"),
    protectiveEquipment: t("Protective equipment"),
    restaurantOrBar: t("A restaurant or bar"),
    retail: t("Shops"),
    selfServiceStore: t("A self-service store with checkouts"),
  };
}
