import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { lockTraining } from "../trainings/lock-training";
import { findCompanyAsk, isTickGood } from "./_utils/duties";
import { getCompanyDay, toIsoDay } from "./_utils/today";
import { readCompanyPart } from "./company-part";

/**
 * Something a law asks the company to do itself, done or not after all, by whoever runs training. What's kept here,
 * such as the policy people sign, nobody ticks.
 */
export const tickDuty = defineTeamsChange({
  input: z.strictObject({ askId: z.string(), isDone: z.boolean(), trainingId: uuidSchema() }),
  name: "tickDuty",
  needs: "runs",
  output: z.object({ isDone: z.boolean() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { askId, isDone, trainingId }) => {
    const { organizationId, personId } = actor;
    const training = await lockTraining(tx, { organizationId, trainingId });
    const card = training?.cardId ? findLawCard(training.cardId) : null;
    const ask = card && findCompanyAsk(card, askId);

    if (!training || !card || !ask || training.state === "retired") {
      return notThere();
    }

    const today = getCompanyDay(await db.teamsCompany.findFirstOrThrow(), now);
    const { ticks, ...part } = readCompanyPart(training);
    const { [askId]: before, ...others } = ticks;
    const isTicked = before !== undefined && isTickGood(ask, { tick: before, today });

    if (isTicked === isDone) {
      return refuse("already");
    }

    const tick = { byId: personId, on: toIsoDay(today) };

    await db.teamsTraining.updateMany({
      data: { companyFacts: { ...part, ticks: isDone ? { ...others, [askId]: tick } : others } },
      where: { id: trainingId },
    });

    return {
      aboutId: trainingId,
      after: { askId, cardId: card.id, isDone },
      before: before ? { ...before } : null,
      output: { isDone },
    };
  },
  tool: false,
});
