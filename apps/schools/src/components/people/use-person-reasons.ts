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
    sameClass: t("They’re in that class already."),
    sameNumber: t("Someone here already has that number."),
    sharedEmail: t("The student logs in with that adult’s email. Change one of the two first."),
    studentEmail: t("That’s the student’s own email. Write their family’s."),
    tooEarly: t("That’s before they joined this class."),
    tooLate: t("Someone has written about them in the new class, so it can’t be undone."),
    unreadable: t("We can’t read that phone or email."),
    unreadableEmail: t("We can’t read that email."),
    yearDecided: t("Their year is closed, so their grade stays."),
  };
}
