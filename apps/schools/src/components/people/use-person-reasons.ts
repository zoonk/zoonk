"use client";

import { useExtracted } from "next-intl";

/** Why a change to someone's records was turned down, for the reasons someone can do something about. */
export function usePersonReasons(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    alreadyThere: t("They’re already there."),
    changedSince: t("Their class has changed since, so it can’t be undone."),
    closedYear: t("That school year is closed."),
    emailTaken: t("Another student has that email."),
    familyEmail: t("That’s their family’s email. Write the student’s own."),
    otherScale: t("They have open grades on another scale. Close those first, or take them out."),
    otherWay: t("Open the other person’s page and join them from there."),
    practiceSpace: t("Only first names until your school is confirmed."),
    rightsApart: t("An adult may do more for one than for the other. Make them the same first."),
    sameClass: t("They’re in that class already."),
    sameNumber: t("Someone here already has that number."),
    sharedEmail: t("The student logs in with that adult’s email. Change one of the two first."),
    tooEarly: t("That’s before they joined this class."),
    tooLate: t("Someone has written about them in the new class, so it can’t be undone."),
    tooYoung: t("They’re too young to log in without your school."),
    unreadable: t("We can’t read that phone or email."),
    unreadableEmail: t("We can’t read that email."),
    yearDecided: t("Their year is closed, so their grade stays."),
  };
}
