import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type RequirementFacts } from "../../requirements/applies-to";
import { getNextLawQuestion, listCompanyLaws } from "../../requirements/company-laws";
import { getWayTaught } from "../../requirements/course-hours";
import {
  COMPANY_FACTS,
  KINDS_OF_WORK,
  type LawCard,
} from "../../requirements/requirement-contract";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { getLawDates } from "./law-dates";
import {
  type LawFacts,
  type PlacedCompany,
  readLawFacts,
  readPlacedCompany,
  toRequirementFacts,
} from "./law-facts";
import { type OurTraining, findOurTrainings } from "./our-trainings";

const MAX_PEOPLE = 5_000_000;
const MAX_RISK_GRADE = 4;

const headcountSchema = z.enum(["company", "region", "workplace"]);
const factSchema = z.enum(COMPANY_FACTS);
const workSchema = z.enum(KINDS_OF_WORK);

const questionSchema = z.discriminatedUnion("kind", [
  z.object({ fact: factSchema, kind: z.literal("company") }),
  z.object({ at: headcountSchema, kind: z.literal("people") }),
  z.object({ kind: z.literal("riskGrade") }),
  z.object({ kind: z.literal("work"), options: z.array(workSchema) }),
]);

/** How often a law wants it, which its list says in a few words. */
function pickOften(card: LawCard, facts: RequirementFacts) {
  const { everyMonths, isCompanysChoice } = getLawDates(card, facts);
  return { everyMonths, isCompanysChoice };
}

function getQuestion(company: PlacedCompany) {
  return getNextLawQuestion(toRequirementFacts(company), new Set(readLawFacts(company).skipped));
}

/** `soon`: a course we haven't finished writing, which no company is offered. */
function getWay(
  card: LawCard,
  { facts, ours }: { facts: RequirementFacts; ours: ReadonlyMap<string, OurTraining> },
) {
  const way = getWayTaught(card, facts);
  return way === "here" && !ours.has(card.id) ? ("soon" as const) : way;
}

/**
 * What laws ask of this company, from where it is, how big it is and what it does, and the one question whose
 * answer would change the list.
 */
export const readLawList = defineTeamsRead({
  input: z.strictObject({}),
  name: "readLawList",
  needs: "runs",
  output: z.object({
    laws: z.array(
      z.object({
        cardId: z.string(),
        /** Every how many months, for a company like this one. Null: once, or as often as it says. */
        everyMonths: z.int().nullable(),
        /** The law wants it again and leaves how often to the company. */
        isCompanysChoice: z.boolean(),
        /** A law orders it for them. Otherwise it's what most companies add. */
        isOrdered: z.boolean(),
        /** Something they couldn't answer decides it. */
        isUnsure: z.boolean(),
        taught: z.enum(["elsewhere", "here", "inPerson", "soon"]),
        trainingId: uuidSchema().nullable(),
      }),
    ),
    place: z.object({
      city: z.string().nullable(),
      country: z.string(),
      region: z.string().nullable(),
    }),
    question: questionSchema.nullable(),
    size: z.int().nullable(),
    work: z.array(z.string()),
  }),
  reach: "company",
  run: async ({ db }) => {
    const [company, trainings, ours] = await Promise.all([
      readPlacedCompany(db),
      db.teamsTraining.findMany({
        select: { cardId: true, id: true },
        where: { cardId: { not: null }, state: { not: "retired" } },
      }),
      findOurTrainings(),
    ]);

    const facts = toRequirementFacts(company);
    const byCard = new Map(trainings.map(({ cardId, id }) => [cardId, id]));

    return {
      laws: listCompanyLaws(facts).map(({ card, isOrdered, isUnsure }) => ({
        cardId: card.id,
        ...pickOften(card, facts),
        isOrdered,
        isUnsure,
        taught: getWay(card, { facts, ours }),
        trainingId: byCard.get(card.id) ?? null,
      })),
      place: company,
      question: getQuestion(company),
      size: company.headcount,
      work: company.work,
    };
  },
  tool: true,
});

const answerSchema = z.discriminatedUnion("kind", [
  z.strictObject({ fact: factSchema, is: z.boolean(), kind: z.literal("company") }),
  z.strictObject({
    at: headcountSchema,
    count: z.int().min(0).max(MAX_PEOPLE),
    kind: z.literal("people"),
  }),
  z.strictObject({ grade: z.int().min(1).max(MAX_RISK_GRADE), kind: z.literal("riskGrade") }),
  /** "I don't know": it isn't asked again, and what it decides stays on the list as unsure. */
  z.strictObject({ key: z.string(), kind: z.literal("skipped") }),
  z.strictObject({ kind: z.literal("work"), work: z.array(workSchema) }),
]);

type Answer = z.output<typeof answerSchema>;

function withAnswer(known: LawFacts, answer: Answer): LawFacts {
  switch (answer.kind) {
    case "company":
      return { ...known, company: { ...known.company, [answer.fact]: answer.is } };
    case "people":
      return answer.at === "company"
        ? known
        : { ...known, people: { ...known.people, [answer.at]: answer.count } };
    case "riskGrade":
      return { ...known, riskGrade: answer.grade };
    case "skipped":
      return { ...known, skipped: [...new Set([...known.skipped, answer.key])] };
    case "work":
      return { ...known, saidWork: true };
    default:
      return answer;
  }
}

/** One answer about the company, which decides what laws ask of it. Answered again, the last one counts. */
export const answerLawQuestion = defineTeamsChange({
  input: z.strictObject({ answer: answerSchema }),
  name: "answerLawQuestion",
  needs: "runs",
  output: z.object({ question: questionSchema.nullable() }),
  reach: "company",
  run: async ({ db }, { answer }) => {
    const company = await readPlacedCompany(db);
    const before = readLawFacts(company);
    const lawFacts = withAnswer(before, answer);

    const changed = {
      lawFacts,
      ...(answer.kind === "work" && { work: answer.work }),
      ...(answer.kind === "people" && answer.at === "company" && { size: answer.count }),
    };

    await db.teamsCompany.updateMany({ data: changed, where: {} });

    return {
      after: { answer: z.json().parse(answer) },
      before: null,
      output: {
        question: getQuestion({
          ...company,
          ...changed,
          headcount: changed.size ?? company.headcount,
        }),
      },
    };
  },
  tool: false,
});
