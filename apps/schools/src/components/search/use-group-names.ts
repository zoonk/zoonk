"use client";

import { useExtracted } from "next-intl";
import { type SearchGroup } from "./build-groups";
import { type WordsRow } from "./words-option";

export type GroupName = SearchGroup["id"] | WordsRow["kind"];

/** What's over each kind of thing a search finds. */
export function useGroupNames(): Record<GroupName, string> {
  const t = useExtracted();

  return {
    ask: t({
      description: "The field for a question about a school's own numbers, such as attendance.",
      message: "Ask about your school",
    }),
    classes: t({ description: "The groups of students a school teaches.", message: "Classes" }),
    help: t({
      description: "Over what somebody typed, to send it to the people who make the app.",
      message: "Ask the Zoonk team",
    }),
    items: t({ description: "A school's official topics.", message: "Library" }),
    pages: t("Pages"),
    people: t({
      description: "[school-people] Everyone at a school.",
      id: "schoolPeople",
      message: "People",
    }),
    subjects: t("Subjects"),
    work: t({
      description: "[class-work] What a class was given to do.",
      id: "classWork",
      message: "Work",
    }),
  };
}
