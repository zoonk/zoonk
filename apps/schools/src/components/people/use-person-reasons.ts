"use client";

import { useExtracted } from "next-intl";

/** Why a change to someone's records was turned down, for the reasons someone can do something about. */
export function usePersonReasons(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    alreadyThere: t("They’re already there."),
    changedSince: t("Their class has changed since, so it can’t be undone."),
    closedYear: t("That school year is closed."),
    otherScale: t(
      "They have grades this term on another scale. Close the term first, or take those grades out.",
    ),
    otherWay: t("Open the other person’s page and join them from there."),
    practiceSpace: t("Only first names until your school is confirmed."),
    sameClass: t("They’re in that class already."),
    sameNumber: t("Someone here already has that number."),
    tooEarly: t("That’s before they joined this class."),
    tooLate: t("Someone has written about them in the new class, so it can’t be undone."),
    unreadable: t("We can’t read that phone or email."),
    yearDecided: t("Their year is closed, so their grade stays."),
  };
}
