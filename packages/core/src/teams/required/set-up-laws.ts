import { type TeamsTraining, eq, tables } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isTaughtHere } from "../../requirements/course-hours";
import { type LawCard, NEEDS } from "../../requirements/requirement-contract";
import { findLawCard, lawCards } from "../../requirements/requirements";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type Counts } from "../access/open-door";
import { notThere, refuse } from "../access/teams-answer";
import { lockKeptTraining } from "../trainings/lock-training";
import { keepText } from "../work/texts";
import { companyPartSchema, listMissingNeeds, readCompanyPart } from "./company-part";
import { readPlacedCompany, toRequirementFacts } from "./law-facts";
import { findOurTrainings } from "./our-trainings";
import { toLawState, toLawTraining } from "./to-law-training";

const MAX_POLICY = 60_000;
const MAX_TITLE = 200;

async function bringBack(db: CompanyDb, cards: readonly LawCard[]): Promise<void> {
  const retired = await db.query.teamsTrainings.findMany({
    where: { cardId: { in: cards.map(({ id }) => id) }, state: "retired" },
  });

  await Promise.all(
    retired.map(async (training) => {
      const card = cards.find(({ id }) => id === training.cardId);

      return (
        card &&
        db
          .update(tables.teamsTrainings)
          .set({ state: toLawState(card, training) })
          .where(eq(tables.teamsTrainings.id, training.id))
      );
    }),
  );
}

/**
 * Each one follows ours. A course we haven't finished writing is refused, and one that's there already stays
 * as it is.
 */
export const setUpLaws = defineTeamsChange({
  input: z.strictObject({ cardIds: z.array(z.string()).min(1).max(lawCards.length) }),
  name: "setUpLaws",
  needs: "runs",
  output: z.object({
    trainings: z.array(
      z.object({
        cardId: z.string(),
        id: uuidSchema(),
        isReady: z.boolean(),
        isTaughtHere: z.boolean(),
      }),
    ),
  }),
  reach: "company",
  run: async ({ db, tx }, { cardIds }) => {
    const cards = [...new Set(cardIds)].map((id) => findLawCard(id));
    const known = cards.filter((card) => card !== null);

    if (known.length < cards.length) {
      return notThere();
    }

    const [company, ours] = await Promise.all([readPlacedCompany(db), findOurTrainings(tx)]);

    const facts = toRequirementFacts(company);

    if (known.some((card) => isTaughtHere(card, facts) && !ours.has(card.id))) {
      return refuse("notWritten");
    }

    const made =
      known.length === 0
        ? []
        : await db
            .insert(tables.teamsTrainings)
            .values(known.map((card) => toLawTraining(card, { company, ours: ours.get(card.id) })))
            .onConflictDoNothing()
            .returning();

    await bringBack(db, known);

    const trainings = await db.query.teamsTrainings.findMany({
      where: { cardId: { in: known.map(({ id }) => id) } },
    });

    return {
      after: { cardIds: made.flatMap(({ cardId }) => cardId ?? []) },
      before: null,
      output: {
        trainings: trainings.flatMap(({ cardId, id, state }) => {
          const card = known.find((one) => one.id === cardId);

          return card
            ? [
                {
                  cardId: card.id,
                  id,
                  isReady: state === "ready",
                  isTaughtHere: isTaughtHere(card, facts),
                },
              ]
            : [];
        }),
      },
    };
  },
  tool: false,
});

async function checkAnswerers(
  db: Counts<"teamsPeople">,
  ids: readonly (string | null | undefined)[],
): Promise<void> {
  const chosen = [...new Set(ids.filter((id) => typeof id === "string"))];

  const here = await db.$count(
    tables.teamsPeople,
    matching.teamsPeople({
      approvedAt: { isNotNull: true },
      id: { in: [...chosen] },
      leftOn: { isNull: true },
      stays: { toDay: { isNull: true } },
    }),
  );

  if (here < chosen.length) {
    notThere();
  }
}

type Said = Partial<Pick<TeamsTraining, "answererId" | "otherAnswererId">>;

const policySchema = z.strictObject({
  language: z.enum(SUPPORTED_LOCALES),
  title: z.string().trim().min(1).max(MAX_TITLE),
  words: z.string().trim().min(1).max(MAX_POLICY),
});

/**
 * What isn't sent stays. Once nothing is missing the course can be given, and what was said can be changed
 * and no longer taken away.
 */
export const saveLawPart = defineTeamsChange({
  input: z.strictObject({
    answererId: uuidSchema().nullable().optional(),
    otherAnswererId: uuidSchema().nullable().optional(),
    policy: policySchema.optional(),
    technicalLead: companyPartSchema.shape.technicalLead,
    trainingId: uuidSchema(),
    words: z.partialRecord(z.enum(NEEDS), z.string().trim()).optional(),
  }),
  name: "saveLawPart",
  needs: "runs",
  output: z.object({ isReady: z.boolean(), missing: z.array(z.enum(NEEDS)) }),
  reach: "people",
  run: async (
    { actor: { organizationId }, db, tx },
    { answererId, otherAnswererId, policy, technicalLead, trainingId, words = {} },
  ) => {
    // Held, so what somebody ticks at the same moment isn't written over.
    const training = await lockKeptTraining(tx, { organizationId, trainingId });
    const card = training.cardId ? findLawCard(training.cardId) : null;

    if (!card) {
      return notThere();
    }

    await checkAnswerers(db, [answererId, otherAnswererId]);

    const people: Said = {
      ...(answererId !== undefined && { answererId }),
      ...(otherAnswererId !== undefined && { otherAnswererId }),
    };

    const before = readCompanyPart(training);
    const asked = Object.entries({ ...before.words, ...words }).filter(([, said]) => said !== "");

    const parsed = companyPartSchema.safeParse({
      ...before,
      technicalLead: technicalLead ?? before.technicalLead,
      words: Object.fromEntries(asked),
    });

    if (!parsed.success) {
      return refuse("notAsked");
    }

    const policyHash = policy
      ? await keepText(db, { ...policy, kind: "policy" })
      : training.policyHash;

    const said = { ...training, ...people, companyFacts: parsed.data, policyHash };

    if (said.answererId !== null && said.answererId === said.otherAnswererId) {
      return refuse("samePerson");
    }

    const missing = listMissingNeeds(card, said);

    if (training.state === "ready" && missing.length > 0) {
      return refuse("stillNeeded");
    }

    await db
      .update(tables.teamsTrainings)
      .set({
        ...people,
        companyFacts: parsed.data,
        policyHash,
        state: missing.length === 0 ? "ready" : "draft",
      })
      .where(eq(tables.teamsTrainings.id, trainingId));

    return {
      aboutId: trainingId,
      after: { ...people, ...parsed.data.words, policy: policyHash },
      before: {
        ...before.words,
        answererId: training.answererId,
        otherAnswererId: training.otherAnswererId,
        policy: training.policyHash,
      },
      output: { isReady: missing.length === 0, missing },
    };
  },
  tool: false,
});
