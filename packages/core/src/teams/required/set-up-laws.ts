import { type TeamsTraining } from "@zoonk/db";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isTaughtHere } from "../../requirements/course-hours";
import { type LawCard, NEEDS } from "../../requirements/requirement-contract";
import { findLawCard, lawCards } from "../../requirements/requirements";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { lockTraining } from "../trainings/lock-training";
import { keepText } from "../work/texts";
import { companyPartSchema, listMissingNeeds, readCompanyPart } from "./company-part";
import { readPlacedCompany, toRequirementFacts } from "./law-facts";
import { type OurTraining, findOurTrainings } from "./our-trainings";

const MAX_POLICY = 60_000;
const MAX_TITLE = 200;

function toLocale(language: string | undefined): SupportedLocale {
  return SUPPORTED_LOCALES.find((locale) => locale === language) ?? "en";
}

/** A law's course can be given once the company said its own part. */
function toState(card: LawCard, training: Parameters<typeof listMissingNeeds>[1]) {
  return listMissingNeeds(card, training).length === 0 ? ("ready" as const) : ("draft" as const);
}

const NOTHING_SAID = {
  answererId: null,
  companyFacts: null,
  otherAnswererId: null,
  policyHash: null,
} as const;

function toNewTraining(
  card: LawCard,
  { language, ours }: { language: SupportedLocale; ours?: OurTraining },
) {
  return {
    cardId: card.id,
    mark: ours?.mark ?? null,
    state: toState(card, NOTHING_SAID),
    title: card.name[language] ?? card.name.en,
    version: ours?.version ?? 1,
  };
}

/** One set up before and put away comes back with everything the company had said. */
async function bringBack(db: CompanyDb, cards: readonly LawCard[]): Promise<void> {
  const retired = await db.teamsTraining.findMany({
    where: { cardId: { in: cards.map(({ id }) => id) }, state: "retired" },
  });

  await Promise.all(
    retired.map(async (training) => {
      const card = cards.find(({ id }) => id === training.cardId);

      return (
        card &&
        db.teamsTraining.updateMany({
          data: { state: toState(card, training) },
          where: { id: training.id },
        })
      );
    }),
  );
}

/**
 * Puts what laws ask on the company's own list, each one following ours. A course we haven't finished writing
 * is refused, and one that's there already stays as it is.
 */
export const setUpLaws = defineTeamsChange({
  input: z.strictObject({ cardIds: z.array(z.string()).min(1).max(lawCards.length) }),
  name: "setUpLaws",
  needs: "runs",
  output: z.object({
    trainings: z.array(z.object({ cardId: z.string(), id: uuidSchema(), isReady: z.boolean() })),
  }),
  reach: "company",
  run: async ({ db, tx }, { cardIds }) => {
    const cards = [...new Set(cardIds)].map((id) => findLawCard(id));
    const known = cards.filter((card) => card !== null);

    if (known.length < cards.length) {
      return notThere();
    }

    const [company, ours] = await Promise.all([
      readPlacedCompany(db),
      findOurTrainings(tx),
    ]);

    const facts = toRequirementFacts(company);

    if (known.some((card) => isTaughtHere(card, facts) && !ours.has(card.id))) {
      return refuse("notWritten");
    }

    const language = toLocale(company.languages[0]);

    const made = await db.teamsTraining.createManyAndReturn({
      data: known.map((card) => toNewTraining(card, { language, ours: ours.get(card.id) })),
      skipDuplicates: true,
    });

    await bringBack(db, known);

    const trainings = await db.teamsTraining.findMany({
      where: { cardId: { in: known.map(({ id }) => id) } },
    });

    return {
      after: { cardIds: made.flatMap(({ cardId }) => cardId ?? []) },
      before: null,
      output: {
        trainings: trainings.flatMap(({ cardId, id, state }) =>
          cardId ? [{ cardId, id, isReady: state === "ready" }] : [],
        ),
      },
    };
  },
  tool: false,
});

/** Who answers, from whoever works there today. */
async function checkAnswerers(
  db: Pick<CompanyDb, "names"> & {
    teamsPerson: { count: (args: { where: object }) => Promise<number> };
  },
  ids: readonly (string | null | undefined)[],
): Promise<void> {
  const chosen = [...new Set(ids.filter((id) => typeof id === "string"))];

  const here = await db.teamsPerson.count({
    where: {
      approvedAt: { not: null },
      id: { in: chosen },
      leftOn: null,
      stays: { some: { toDay: null } },
    },
  });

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
 * What only the company can say about a law's course: who to tell, its policy, its exits. What isn't sent stays.
 * Once nothing is missing the course can be given, and what was said can be changed and no longer taken away.
 */
export const saveLawPart = defineTeamsChange({
  input: z.strictObject({
    answererId: uuidSchema().nullable().optional(),
    otherAnswererId: uuidSchema().nullable().optional(),
    policy: policySchema.optional(),
    technicalLead: companyPartSchema.shape.technicalLead,
    trainingId: uuidSchema(),
    /** By what the law's card asks for. Empty words take it back. */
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
    const training = await lockTraining(tx, { organizationId, trainingId });
    const card = training?.cardId ? findLawCard(training.cardId) : null;

    if (!training || !card || training.state === "retired") {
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

    await db.teamsTraining.updateMany({
      data: {
        ...people,
        companyFacts: parsed.data,
        policyHash,
        state: missing.length === 0 ? "ready" : "draft",
      },
      where: { id: trainingId },
    });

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
