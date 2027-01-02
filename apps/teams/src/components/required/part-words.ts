import { getPlaceName } from "@/components/company/fact-words";
import { useWorkWords } from "@/components/company/work-words";
import { readWords } from "@/lib/read-words";
import {
  type LawCard,
  type LawNeed,
  isWorkplace,
} from "@zoonk/core/requirements/requirement-contract";
import { type readRequired } from "@zoonk/core/teams/required/read-required";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type Requirement = z.output<typeof readRequired.output>;
/** Without its people, who can be thousands and are never all sent to a browser. */
export type RequirementFacts = Omit<Requirement, "covered" | "missing" | "remind" | "words">;

export function toFacts({
  covered: _covered,
  missing: _missing,
  remind: _remind,
  words: _words,
  ...facts
}: Requirement): RequirementFacts {
  return facts;
}

export type Part = Requirement["part"];

/** Two people come from one need, one row each. */
export type PartRow = {
  /** Asked for on the way to giving the course, and it can be given without. */
  canWait: boolean;
  id: "answerer" | "otherAnswerer" | Exclude<LawNeed, "contacts" | "questionsContact">;
  isMissing: boolean;
  isOptional: boolean;
  /** Its law wants it before the course, which people can take without meanwhile. */
  isWantedFirst?: boolean;
  label: string;
  /** People only have to be able to get to it, so where it is can be said in its place. */
  mayStayOnPaper?: boolean;
  /** An official one to start from. */
  template?: { name: string; url: string };
  without?: string;
  /** Null while nobody said. */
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

/** The kinds of place and the town, as the company said them when it opened or picked its laws. */
export function useWhereTheyWork({ worksAt }: Part): string {
  const locale = useAppLocale();
  const words = useWorkWords();
  const { city, region, work } = worksAt;
  const kinds = work.filter((one) => isWorkplace(one)).map((one) => words[one]);
  const town = city || region ? getPlaceName({ facts: worksAt, locale }) : "";
  return [kinds.join(", "), town].filter(Boolean).join("\n");
}

export function usePartRows(
  card: LawCard | null,
  { canPickOther, part }: Pick<Requirement, "canPickOther" | "part">,
): PartRow[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const { before = [], needs = [], texts = [] } = card ?? {};
  const people = needs.filter(({ id }) => PEOPLE_NEEDS.has(id));
  const needsTwo = people.some(({ id }) => id === "contacts");

  const row = ({ id, isOptional, ...given }: Omit<PartRow, "isMissing" | "said">): PartRow => {
    const said = readSaid(id, part);
    return { ...given, id, isMissing: said === null && !isOptional, isOptional, said };
  };

  const answerers =
    people.length > 0
      ? [
          row({
            canWait: false,
            id: "answerer",
            isOptional: false,
            label: t({
              description:
                "Label over the person of a company who answers questions about a course.",
              message: "Who answers questions",
            }),
          }),
          (canPickOther || part.otherAnswerer) &&
            row({
              canWait: true,
              id: "otherAnswerer",
              isOptional: !needsTwo,
              label: t({
                description:
                  "Label over a second person who answers questions about a course, for whoever can't ask the first.",
                message: "Somebody else to ask",
              }),
            }),
        ]
      : [];

  const first = new Set(
    before.flatMap((clause) => (clause.kind === "says" ? (clause.need ?? []) : [])),
  );

  return [
    ...answerers.filter((other) => other !== null),
    ...needs.flatMap(({ id, isOptional = false, mayStayOnPaper, template, without, words }) =>
      id === "contacts" || id === "questionsContact"
        ? []
        : [
            row({
              // It's printed on each certificate, which nobody can change after.
              canWait: id !== "technicalLead" || !first.has(id),
              id,
              isOptional,
              isWantedFirst: first.has(id),
              label: readWords(words, locale),
              mayStayOnPaper: mayStayOnPaper !== undefined,
              template: texts.find((text) => text.id === template?.text),
              without: without && readWords(without.words, locale),
            }),
          ],
    ),
  ];
}
