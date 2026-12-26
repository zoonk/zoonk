import { type TeamsTraining, eq, tables } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { NEEDS } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type Counts } from "../access/open-door";
import { notThere, refuse } from "../access/teams-answer";
import { lockKeptTraining } from "../trainings/lock-training";
import { keepText } from "../work/texts";
import { companyPartSchema, listMissingNeeds, readCompanyPart } from "./company-part";

export const MAX_POLICY = 60_000;
const MAX_TITLE = 200;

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
