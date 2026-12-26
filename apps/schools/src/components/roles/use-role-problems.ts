"use client";

import { useExtracted } from "next-intl";

/** Why a change to a role was turned down, for whoever can do something about it. */
export function useRoleProblems(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    inUse: t("Someone still has this role. Take it from them first."),
    isStudent: t("They’re a student here."),
    lastOne: t("Someone must still be able to change roles. Give that to another person first."),
    nameTaken: t("Another role has that name."),
    noClass: t("Pick a class."),
    noStudent: t("Pick a student."),
    notYours: t("You can’t give what you don’t have."),
    pastDay: t("Pick a last day from today on."),
    tooMany: t("That’s as many roles as a school can have."),
  };
}
