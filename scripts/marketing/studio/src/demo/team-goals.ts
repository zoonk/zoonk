"use client";

import { useExtracted } from "next-intl";

export function useSofaGoals(): string[] {
  const t = useExtracted("teamDemo");
  return [t("Find out what she needs"), t("Say only what’s true"), t("Agree on a day")];
}

export function useHotelGoals(): string[] {
  const t = useExtracted("teamDemo");

  return [
    t("Ask why {share}", { share: "20%" }),
    t("Get something for every step down"),
    t("Agree on a next step"),
  ];
}
