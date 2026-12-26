import { type TeamsTraining } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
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

/**
 * What a company wrote, in another language some of its people read. `of` is the hash of the words it says again, so it
 * counts for nothing once those change. `askedAt` is while it's being written.
 */
const inAnotherSchema = z.object({
  askedAt: z.iso.datetime().nullable().default(null),
  policy: z.object({ hash: z.string(), of: z.string() }).nullable().default(null),
  words: z
    .object({ of: z.string(), words: z.partialRecord(z.enum(writtenNeeds), z.string()) })
    .nullable()
    .default(null),
});

const tickSchema = z.object({ byId: uuidSchema(), on: z.iso.date() });

/** What `TeamsTraining.companyFacts` holds. `ticks` go by the line of the law's card. */
export const companyPartSchema = z.object({
  inOthers: z.partialRecord(z.enum(SUPPORTED_LOCALES), inAnotherSchema).default({}),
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

export type CompanyWords = { hash: string; text: string; words: CompanyPart["words"] };

function toCompanyWords(words: CompanyPart["words"]): CompanyWords | null {
  const text = writtenNeeds.flatMap((need) => words[need] ?? []).join("\n\n");
  return text ? { hash: sha256(text), text, words } : null;
}

/**
 * What a company wrote for its people about a course, as they read it: theirs word for word, so its hash says which
 * words somebody saw. Null with nothing written.
 */
export function readCompanyWords(
  training: Pick<TeamsTraining, "companyFacts">,
): CompanyWords | null {
  return toCompanyWords(readCompanyPart(training).words);
}

/** The same words in another language, while they still say what the company's own say. */
export function readCompanyWordsIn(
  training: Pick<TeamsTraining, "companyFacts">,
  language: string,
): CompanyWords | null {
  const said = findIn(training, language)?.words;
  const own = readCompanyWords(training);
  return said && said.of === own?.hash ? toCompanyWords(said.words) : null;
}

/** The hash of its policy's words in another language, while they still say what the company's own say. */
export function findPolicyHashIn(
  training: Pick<TeamsTraining, "companyFacts" | "policyHash">,
  language: string,
): string | null {
  const said = findIn(training, language)?.policy;
  return said && said.of === training.policyHash ? said.hash : null;
}

export function findIn(training: Pick<TeamsTraining, "companyFacts">, language: string) {
  const { inOthers } = readCompanyPart(training);
  return Object.entries(inOthers).find(([known]) => known === language)?.[1] ?? null;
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

/** Somebody at the company can always answer. What it has to write waits, unless it's printed on each certificate. */
function isNeededFirst(card: LawCard, need: LawNeed): boolean {
  return (
    need === "contacts" ||
    need === "questionsContact" ||
    (need === "technicalLead" && isWantedFirst(card, need))
  );
}

function isWantedFirst({ before }: LawCard, need: LawNeed): boolean {
  return before.some((clause) => clause.kind === "says" && clause.need === need);
}

/** What its law wants before the course and nobody wrote yet, which people take without meanwhile. */
export function listLate(card: LawCard, training: Given): LawNeed[] {
  return card.needs
    .map(({ id }) => id)
    .filter((need) => isWantedFirst(card, need) && !hasNeed(training, need));
}

/** What stops a course from being given. The rest can be added while people take it. */
export function listMissingNeeds(card: LawCard, training: Given): LawNeed[] {
  return card.needs
    .map(({ id }) => id)
    .filter((need) => isNeededFirst(card, need) && !hasNeed(training, need));
}
