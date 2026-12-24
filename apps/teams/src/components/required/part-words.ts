import { readWords } from "@/lib/laws";
import { type LawCard, type LawNeed } from "@zoonk/core/requirements/requirement-contract";
import { type readRequired } from "@zoonk/core/teams/required/read-required";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type Requirement = z.output<typeof readRequired.output>;
export type Part = Requirement["part"];

/** What only the company can say, by who or what answers it. Two people come from one need, one row each. */
export type PartRow = {
  id: "answerer" | "otherAnswerer" | Exclude<LawNeed, "contacts" | "questionsContact">;
  isMissing: boolean;
  isOptional: boolean;
  label: string;
  /** What it says today, or null while nobody said. */
  said: string | null;
};

const PEOPLE_NEEDS = new Set<LawNeed>(["contacts", "questionsContact"]);

function readSaid(id: PartRow["id"], part: Part): string | null {
  if (id === "answerer" || id === "otherAnswerer") {
    return part[id]?.name ?? null;
  }

  if (id === "policy") {
    return part.policy ? (part.policy.title ?? part.policy.words) : null;
  }

  if (id === "technicalLead") {
    const { name, qualification } = part.technicalLead ?? {};
    return [name, qualification].filter(Boolean).join(", ") || null;
  }

  return part.words[id] ?? null;
}

/** The rows a company fills before a law's course can be given. */
export function usePartRows(card: LawCard, part: Part): PartRow[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const people = card.needs.filter(({ id }) => PEOPLE_NEEDS.has(id));
  const needsTwo = people.some(({ id }) => id === "contacts");

  const row = (id: PartRow["id"], label: string, isOptional = false): PartRow => {
    const said = readSaid(id, part);
    return { id, isMissing: said === null && !isOptional, isOptional, label, said };
  };

  const answerers =
    people.length > 0
      ? [
          row(
            "answerer",
            t({
              description:
                "Label over the person of a company who answers questions about a course.",
              message: "Who answers questions",
            }),
          ),
          row(
            "otherAnswerer",
            t({
              description:
                "Label over a second person who answers questions about a course, for whoever can't ask the first.",
              message: "Somebody else to ask",
            }),
            !needsTwo,
          ),
        ]
      : [];

  return [
    ...answerers,
    ...card.needs.flatMap(({ id, isOptional = false, words }) =>
      id === "contacts" || id === "questionsContact"
        ? []
        : [row(id, readWords(words, locale), isOptional)],
    ),
  ];
}
