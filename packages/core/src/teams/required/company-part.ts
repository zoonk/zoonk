import { type TeamsTraining } from "@zoonk/db";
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
    contacts: training.answererId !== null && training.otherAnswererId !== null,
    policy: training.policyHash !== null,
    questionsContact: training.answererId !== null,
    technicalLead: part.technicalLead !== undefined,
  };

  return others[need];
}

export function countMissing(card: LawCard, training: Given): number {
  const answerers = [training.answererId, training.otherAnswererId];

  return listMissingNeeds(card, training).reduce(
    (sum, need) =>
      sum +
      (need === "contacts" ? answerers.filter((answererId) => answererId === null).length : 1),
    0,
  );
}

export function listMissingNeeds(card: LawCard, training: Given): LawNeed[] {
  return card.needs
    .filter(({ id, isOptional }) => !isOptional && !hasNeed(training, id))
    .map(({ id }) => id);
}
