import { type TeamsTraining } from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LawCard, type LawNeed, NEEDS } from "../../requirements/requirement-contract";

const MAX_WORDS = 4000;
const MAX_NAME = 120;

const wordsSchema = z.string().trim().min(1).max(MAX_WORDS);

const technicalLeadSchema = z.strictObject({
  name: z.string().trim().min(1).max(MAX_NAME),
  qualification: z.string().trim().min(1).max(MAX_NAME),
});

/** Who answers questions is on the training, and the policy is a text to sign. The rest is what a company writes. */
const ANSWERED_ELSEWHERE = ["contacts", "policy", "questionsContact", "technicalLead"] as const;
type AnsweredElsewhere = (typeof ANSWERED_ELSEWHERE)[number];

export type WrittenNeed = Exclude<LawNeed, AnsweredElsewhere>;

const writtenNeeds = NEEDS.filter(
  (need): need is WrittenNeed => !ANSWERED_ELSEWHERE.some((other) => other === need),
);

const tickSchema = z.object({ byId: uuidSchema(), on: z.iso.date() });

/** What `TeamsTraining.companyFacts` holds. `ticks` go by the line of the law's card. */
export const companyPartSchema = z.object({
  technicalLead: technicalLeadSchema.optional(),
  ticks: z.record(z.string(), tickSchema).default({}),
  words: z.partialRecord(z.enum(writtenNeeds), wordsSchema).default({}),
});

export type CompanyPart = z.output<typeof companyPartSchema>;

export function readCompanyPart({
  companyFacts,
}: Pick<TeamsTraining, "companyFacts">): CompanyPart {
  return companyPartSchema.parse(companyFacts ?? {});
}

/**
 * What a company wrote for its people about a course, as they read it: theirs word for word, so its hash says which
 * words somebody saw. Null with nothing written.
 */
export function readCompanyWords(
  training: Pick<TeamsTraining, "companyFacts">,
): { hash: string; words: CompanyPart["words"]; text: string } | null {
  const { words } = readCompanyPart(training);
  const text = writtenNeeds.flatMap((need) => words[need] ?? []).join("\n\n");
  return text ? { hash: sha256(text), text, words } : null;
}

type Given = Pick<TeamsTraining, "answererId" | "companyFacts" | "otherAnswererId" | "policyHash">;

function isWritten(need: LawNeed): need is WrittenNeed {
  return writtenNeeds.some((written) => written === need);
}

function hasNeed(training: Given, need: LawNeed): boolean {
  const part = readCompanyPart(training);

  if (isWritten(need)) {
    return part.words[need] !== undefined;
  }

  const others: Record<AnsweredElsewhere, boolean> = {
    // A second one, for whoever can't ask the first, comes when there's somebody.
    contacts: training.answererId !== null,
    policy: training.policyHash !== null,
    questionsContact: training.answererId !== null,
    technicalLead: part.technicalLead !== undefined,
  };

  return others[need];
}

/** Somebody at the company can always answer. What it has to write waits, unless the law wants it first. */
function isNeededFirst({ before }: LawCard, need: LawNeed): boolean {
  return (
    need === "contacts" ||
    need === "questionsContact" ||
    before.some((clause) => clause.kind === "says" && clause.need === need)
  );
}

/** What stops a course from being given. The rest can be added while people take it. */
export function listMissingNeeds(card: LawCard, training: Given): LawNeed[] {
  return card.needs
    .map(({ id }) => id)
    .filter((need) => isNeededFirst(card, need) && !hasNeed(training, need));
}
