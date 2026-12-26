import { type ClassField } from "@zoonk/core/requirements/certificate-fields";
import { useExtracted } from "next-intl";
import { type ClassFacts, toMinutes } from "./class-facts";

/** The first thing still missing, from the top of the page down, for a button nobody can press yet. Null: nothing. */
export function useMissingFact({
  facts: { at, by, day, hours, jobTitle, qualification },
  fields,
  hasGroups,
  people,
}: {
  facts: ClassFacts;
  fields: readonly ClassField[];
  hasGroups: boolean;
  people: number;
}): string | null {
  const t = useExtracted();

  const asked = [
    {
      isMissing: !day,
      words: t({
        description: "In a button nobody can press yet: the day of a training is missing.",
        message: "Pick the day",
      }),
    },
    {
      isMissing: fields.includes("hours") && toMinutes(hours) === null,
      words: t({
        description: "In a button nobody can press yet: how many hours a training was is missing.",
        message: "Say how many hours",
      }),
    },
    {
      isMissing: !at.trim(),
      words: t({
        description: "In a button nobody can press yet: the place of a training is missing.",
        message: "Say where it was",
      }),
    },
    {
      isMissing: !by.trim(),
      words: t({
        description: "In a button nobody can press yet: who taught a training is missing.",
        message: "Say who taught it",
      }),
    },
    {
      isMissing: fields.includes("instructorQualifications") && !qualification.trim(),
      words: t({
        description:
          "In a button nobody can press yet: the profession and registration of whoever taught a training is missing.",
        message: "Say their profession",
      }),
    },
    {
      isMissing: fields.includes("jobTitle") && !jobTitle.trim(),
      words: t({
        description:
          "In a button nobody can press yet: the job of the people in a training is missing.",
        message: "Say what they work as",
      }),
    },
    {
      isMissing: !hasGroups,
      words: t({
        description:
          "In a button nobody can press yet: nobody picked which of the people a law names a training was for.",
        message: "Pick who it was for",
      }),
    },
    {
      isMissing: people === 0,
      words: t({
        description: "In a button nobody can press yet: nobody is marked as in a training.",
        message: "Pick who was there",
      }),
    },
  ];

  return asked.find(({ isMissing }) => isMissing)?.words ?? null;
}
