import {
  BILL_CURRENCIES,
  type BillCurrency,
  getBillCurrency,
} from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES, toBillCents } from "@zoonk/company-prices/team-amounts";
import { db, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { isAlone } from "../is-alone";
import { MAX_FREE_LESSONS } from "../writing/claim-free-course";
import { type Brief, readBrief } from "./brief";
import { RULES_IN_A_CALL } from "./points/rules-in-a-call";

/** About what one lesson costs the company, and one in another language, in the currency it's billed in. */
async function readLessonPrice(
  client: CompanyDb,
): Promise<{ currency: BillCurrency; lessonCents: number; translationCents: number }> {
  const company = foundRow(await client.query.teamsCompanies.findFirst());
  const asked = company.currency ?? getBillCurrency(company.country);
  const currency = BILL_CURRENCIES.find((code) => code === asked) ?? "usd";
  const { lesson, translation } = TEAM_PRICES[currency];
  return { currency, lessonCents: lesson, translationCents: translation };
}

/** About what writing a named course costs, all of it, before anybody presses for it. */
export async function readAbout(client: CompanyDb, lessons: readonly { writing: string }[]) {
  const { currency, lessonCents } = await readLessonPrice(client);
  const count = lessons.filter(({ writing }) => writing === "notStarted").length;
  return { cents: lessonCents * count, currency, lessonCents };
}

/** In dollar cents, for each call that looks for rules in a course. One costs a company less. */
const CHECK_CENTS = 1;

type Kind = "company" | "free" | "noPlan";

/** By what `findPayer` and `requestWriting` go by, so what's said before a press is what it costs. */
async function findKind(
  client: CompanyDb,
  {
    brief,
    now,
    organizationId,
    trainingId,
  }: { brief: Brief | null; now: Date; organizationId: string; trainingId?: string },
): Promise<Kind> {
  if (await hasLivePlan(organizationId, { now })) {
    return "company";
  }

  const { freeTrainingId } = foundRow(await client.query.teamsCompanies.findFirst());

  const isFree =
    brief && freeTrainingId === trainingId
      ? brief.freeLessons < MAX_FREE_LESSONS
      : freeTrainingId === null && (await isAlone(db, organizationId));

  return isFree ? "free" : "noPlan";
}

/** Null with no rule to look for and no document to read, which costs nothing. */
async function readCheckCents(
  client: CompanyDb,
  {
    brief: { documentIds, owed },
    currency,
    trainingId,
  }: { brief: Brief; currency: BillCurrency; trainingId: string },
): Promise<number | null> {
  const rules = await client.$count(
    tables.teamsPoints,
    matching.teamsPoints({ settledById: { isNull: true }, trainingId, words: { ne: "" } }),
  );

  const isReadAgain = owed.reading !== null && documentIds.length > 0;
  const calls = Math.max(Math.ceil(rules / RULES_IN_A_CALL), Number(isReadAgain));
  return calls > 0 ? toBillCents({ currency, usdCents: calls * CHECK_CENTS }) : null;
}

export const seeWritingCost = defineTeamsRead({
  /** `trainingId`: for what's written in that one, which can be the free one still. */
  input: z.strictObject({ trainingId: uuidSchema().optional() }),
  name: "seeWritingCost",
  needs: "writes",
  output: z.object({
    /** About what it costs to look for the rules of `trainingId` in its lessons. Null when that's free. */
    checkCents: z.int().nullable(),
    currency: z.enum(BILL_CURRENCIES),
    /** `free`: the one course of somebody alone, before it or while it has tries left. `noPlan`: nothing new is written. */
    kind: z.enum(["company", "free", "noPlan"]),
    lessonCents: z.int(),
    translationCents: z.int(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client, now }, { trainingId }) => {
    const [training, price] = await Promise.all([
      trainingId ? client.query.teamsTrainings.findFirst({ where: { id: trainingId } }) : null,
      readLessonPrice(client),
    ]);

    if (training === undefined) {
      return notThere();
    }

    const brief = training && readBrief(training.brief);
    const kind = await findKind(client, { brief, now, organizationId, trainingId });

    return {
      ...price,
      checkCents:
        kind === "company" && brief && trainingId
          ? await readCheckCents(client, { brief, currency: price.currency, trainingId })
          : null,
      kind,
    };
  },
  tool: false,
});
