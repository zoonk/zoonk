"use client";

import { type KindOfWork } from "@zoonk/core/requirements/requirement-contract";
import { useExtracted } from "next-intl";

/** What people do at a company, which decides the laws and the examples it gets. */
export function useWorkWords(): Record<KindOfWork, string> {
  const t = useExtracted("companyWork");

  return {
    callCenter: t("A call center"),
    construction: t("Construction"),
    consumerFinance: t("Loans and accounts for consumers"),
    foodService: t("Making or serving food"),
    forklifts: t("Forklifts"),
    healthCare: t("Health care"),
    heights: t("Work at height"),
    machines: t("Machines"),
    office: t("An office"),
    protectiveEquipment: t("Protective equipment"),
    restaurantOrBar: t("A restaurant or a bar"),
    retail: t("Shops"),
    selfServiceStore: t("Self-service stores"),
  };
}
