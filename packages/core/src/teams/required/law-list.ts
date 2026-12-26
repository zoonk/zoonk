import { tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getAmount } from "../../requirements/amounts";
import { type RequirementFacts } from "../../requirements/applies-to";
import { type Clock, getClock } from "../../requirements/clocks";
import {
  type LawQuestion,
  getNextLawQuestion,
  listCompanyLaws,
  readPicked,
} from "../../requirements/company-laws";
import { getLawQuestionKey } from "../../requirements/law-question-key";
import {
  ACTIVITIES,
  type Activity,
  COMPANY_FACTS,
  COUNTS,
  type LawCard,
  isActivity,
} from "../../requirements/requirement-contract";
import { listTextsHere } from "../../requirements/rules";
import { type MissingFact } from "../../requirements/where";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { companyFactsSchema } from "../company/company-facts";
import { getCompanyDay } from "./_utils/today";
import { getWayHere, wayHereSchema } from "./_utils/way-taught";
import {
  type LawFacts,
  type PlacedCompany,
  extentSchema,
  readLawFacts,
  readPlacedCompany,
  toRequirementFacts,
  withoutOthers,
} from "./law-facts";
import { oftenSchema } from "./often";
import { findOurTrainings } from "./our-trainings";
import { pickLawsAgain } from "./pick-laws-again";

const MAX_PEOPLE = 5_000_000;
const MAX_RISK_GRADE = 4;

const countSchema = z.enum(COUNTS);
const factSchema = z.enum(COMPANY_FACTS);
const activitySchema = z.enum(ACTIVITIES);

const factQuestions = [
  z.object({ city: z.string(), kind: z.literal("city") }),
  z.object({ kind: z.literal("count"), of: countSchema }),
  z.object({ country: z.string(), kind: z.literal("region") }),
  z.object({ kind: z.literal("riskGrade") }),
] as const;

const missingSchema = z.discriminatedUnion("kind", [
  z.object({ activity: activitySchema, kind: z.literal("does") }),
  z.object({ fact: factSchema, kind: z.literal("is") }),
  ...factQuestions,
]) satisfies z.ZodType<MissingFact>;

const citySchema = companyFactsSchema.shape.city.unwrap();
const aboutSchema = z.enum(["more", "tasks", "workplaces"]);

const questionSchema = z.discriminatedUnion("kind", [
  z.object({ about: aboutSchema, kind: z.literal("does"), options: z.array(activitySchema) }),
  z.object({
    /** What the question says a law counts from today, where it moves every so often. */
    amount: z.int().nullable().optional(),
    fact: factSchema,
    kind: z.literal("is"),
  }),
  ...factQuestions,
]) satisfies z.ZodType<LawQuestion>;

function pickClock(
  card: LawCard,
  facts: RequirementFacts,
): Pick<Clock, "everyMonths" | "groupId" | "monthsAtFirst" | "often"> {
  const { everyMonths, groupId, monthsAtFirst, often } = getClock(card, facts);
  return { everyMonths, groupId, monthsAtFirst, often };
}

function getQuestion(
  company: PlacedCompany & Parameters<typeof getCompanyDay>[0],
  now: Date,
): z.output<typeof questionSchema> | null {
  const { skipped } = readLawFacts(company);
  const question = getNextLawQuestion(toRequirementFacts(company), new Set(skipped));

  return question?.kind === "is"
    ? { ...question, amount: getAmount(question.fact, toIsoDay(getCompanyDay(company, now))) }
    : question;
}

export const readLawList = defineTeamsRead({
  input: z.strictObject({}),
  name: "readLawList",
  needs: "runs",
  output: z.object({
    laws: z.array(
      z.object({
        cardId: z.string(),
        everyMonths: z.int().nullable(),
        /** Whose `everyMonths` it is: the first of the law's groups this company may have. */
        groupId: z.string(),
        isOrdered: z.boolean(),
        isUnsure: z.boolean(),
        /** What the company would have to know to be sure. */
        missing: z.array(missingSchema),
        /** Until the second time, where the law sets another number for it. */
        monthsAtFirst: z.int().nullable(),
        often: oftenSchema,
        /** The day it starts, while that's ahead. */
        startsOn: z.iso.date().nullable(),
        taught: wayHereSchema,
        /** The one to open, among the card's texts. */
        textId: z.string().nullable(),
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
    /** Questions it left for later, which can be asked again. */
    skipped: z.int().nonnegative(),
    work: z.array(z.string()),
  }),
  reach: "company",
  run: async ({ db, now }) => {
    const [company, trainings, ours] = await Promise.all([
      readPlacedCompany(db),
      db.query.teamsTrainings.findMany({
        columns: { cardId: true, id: true },
        where: { cardId: { isNotNull: true }, state: { ne: "retired" } },
      }),
      findOurTrainings(),
    ]);

    const facts = toRequirementFacts(company);
    const today = toIsoDay(getCompanyDay(company, now));
    const byCard = new Map(trainings.map(({ cardId, id }) => [cardId, id]));

    return {
      laws: listCompanyLaws(facts).map(({ card, isOrdered, isUnsure, missing, since }) => ({
        cardId: card.id,
        ...pickClock(card, facts),
        isOrdered,
        isUnsure,
        missing: [...missing],
        startsOn: since && since > today ? since : null,
        taught: getWayHere(card, { facts, ours }),
        textId: listTextsHere(card, facts)[0] ?? null,
        trainingId: byCard.get(card.id) ?? null,
      })),
      place: company,
      question: getQuestion(company, now),
      size: company.headcount,
      skipped: readLawFacts(company).skipped.length,
      work: company.work,
    };
  },
  tool: true,
});

const answerSchema = z.discriminatedUnion("kind", [
  /** What it skipped is asked again. */
  z.strictObject({ kind: z.literal("askAgain") }),
  z.strictObject({ city: citySchema, kind: z.literal("city"), who: extentSchema }),
  z.strictObject({
    count: z.int().min(0).max(MAX_PEOPLE),
    kind: z.literal("count"),
    of: countSchema,
  }),
  z.strictObject({
    about: aboutSchema,
    /** The rest of `options` stays unsaid, and what it decides stays on the list as unsure. */
    isUnsure: z.boolean().default(false),
    kind: z.literal("does"),
    options: z.array(activitySchema),
    picked: z.array(activitySchema),
  }),
  z.strictObject({
    fact: factSchema,
    /** `some`: of one of its workplaces and not of another. */
    is: z.union([z.boolean(), z.literal("some")]),
    kind: z.literal("is"),
  }),
  z.strictObject({ kind: z.literal("region"), region: companyFactsSchema.shape.region.unwrap() }),
  z.strictObject({ grade: z.int().min(1).max(MAX_RISK_GRADE), kind: z.literal("riskGrade") }),
  /** "I don't know": it isn't asked again, and what it decides stays on the list as unsure. */
  z.strictObject({ key: z.string(), kind: z.literal("skipped") }),
]);

type Answer = z.output<typeof answerSchema>;
type Picked = Extract<Answer, { kind: "does" }>;

function skip(known: LawFacts, keys: readonly string[]): LawFacts {
  return { ...known, skipped: [...new Set([...known.skipped, ...keys])] };
}

function withPicked(
  known: LawFacts,
  { does, sent: { isUnsure, picked, ...asked } }: { does: readonly Activity[]; sent: Picked },
): LawFacts {
  const said = readPicked({ ...asked, does, isUnsure, picked });
  const isNo = (activity: Activity) => said[activity] === false;
  const not = withoutOthers(known, { others: asked.options.filter((one) => isNo(one)), picked });

  const open = asked.options.filter((activity) => said[activity] === undefined);
  const facts = { ...known, not };

  return isUnsure
    ? skip(
        facts,
        open.map((activity) => getLawQuestionKey({ activity, kind: "does" })),
      )
    : facts;
}

function withAnswer(
  known: LawFacts,
  { answer, does }: { answer: Answer; does: readonly Activity[] },
): LawFacts {
  switch (answer.kind) {
    case "askAgain":
      return { ...known, skipped: [] };
    case "city":
      return { ...known, cities: { ...known.cities, [answer.city]: answer.who } };
    case "count":
      return answer.of === "company"
        ? known
        : { ...known, counts: { ...known.counts, [answer.of]: answer.count } };
    case "does":
      return withPicked(known, { does, sent: answer });
    case "is":
      return { ...known, is: { ...known.is, [answer.fact]: answer.is } };
    case "region":
      return known;
    case "riskGrade":
      return { ...known, riskGrade: answer.grade };
    case "skipped":
      return skip(known, [answer.key]);
    default:
      return answer;
  }
}

export const answerLawQuestion = defineTeamsChange({
  input: z.strictObject({ answer: answerSchema }),
  name: "answerLawQuestion",
  needs: "runs",
  output: z.object({ question: questionSchema.nullable() }),
  reach: "company",
  run: async ({ actor: { organizationId }, db, now, tx }, { answer }) => {
    const company = await readPlacedCompany(db);
    const before = readLawFacts(company);
    const does = company.work.filter((activity) => isActivity(activity));
    const lawFacts = withAnswer(before, { answer, does });

    const changed = {
      lawFacts,
      ...(answer.kind === "region" && { region: answer.region }),
      ...(answer.kind === "does" && { work: [...new Set([...company.work, ...answer.picked])] }),
      ...(answer.kind === "count" && answer.of === "company" && { size: answer.count }),
    };

    await db.update(tables.teamsCompanies).set(changed);
    await pickLawsAgain(tx, { before: company, organizationId });

    return {
      after: { answer: z.json().parse(answer) },
      before: null,
      output: { question: getQuestion({ ...company, ...changed }, now) },
    };
  },
  tool: false,
});
