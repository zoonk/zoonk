"use client";

import { type SchoolArea } from "@zoonk/core/schools/access/areas";
import { useExtracted } from "next-intl";

/** What each part of a school's records is called, wherever someone's rights or the history name it. */
export function useAreaNames(marks: string): Record<SchoolArea, string> {
  const t = useExtracted();

  return {
    asks: t("Students who asked to talk"),
    attendance: t("Attendance"),
    care: t("Students to look out for"),
    classes: t("Classes"),
    contacts: t({ description: "Families, their phones and addresses.", message: "Families" }),
    custody: t("What each adult may do"),
    exports: t({ description: "Files taken out of the app.", message: "Downloads" }),
    health: t("Health"),
    history: t({ description: "Who saw or changed what in a school.", message: "Who did what" }),
    keys: t({ description: "How a class's students sign in.", message: "Logging in" }),
    learning: t("What students know"),
    marks,
    messages: t("Messages"),
    money: t("Money"),
    notes: t("Teachers’ notes"),
    people: t({
      description: "[school-people] Everyone at a school.",
      id: "schoolPeople",
      message: "People",
    }),
    results: t("Results"),
    roles: t("Who sees what"),
    rounds: t({
      description: "Tests one office gives to many classes at once.",
      message: "Tests for many classes",
    }),
    schools: t({ description: "The schools of a town.", message: "Schools" }),
    settings: t("Settings"),
    teaching: t({ description: "Plans and the class diary.", message: "Lesson plans" }),
    work: t({ description: "What students are given to do.", message: "Work and tests" }),
  };
}

/** Whom a role is given for. */
export function useReachNames() {
  const t = useExtracted();

  return {
    classes: t({ description: "How far a role goes.", message: "Own classes" }),
    school: t({ description: "How far a role goes.", message: "Whole school" }),
    students: t({ description: "How far a role goes.", message: "Own students" }),
  };
}
