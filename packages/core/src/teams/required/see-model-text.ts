import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { fillModelText } from "../../requirements/models/model-texts";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";

/** The policy a government wrote for whoever has none, with the company's name and who to tell in its blanks. */
export const seeModelText = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeModelText",
  needs: "runs",
  output: z.object({
    model: z
      .object({
        language: z.enum(SUPPORTED_LOCALES),
        title: z.string(),
        url: z.string(),
        words: z.string(),
      })
      .nullable(),
  }),
  reach: "company",
  run: async ({ db }, { trainingId }) => {
    const [training, { name }] = await Promise.all([
      db.query.teamsTrainings.findFirst({ where: { id: trainingId, state: { ne: "retired" } } }),
      db.organization.read(),
    ]);

    if (!training?.cardId) {
      return notThere();
    }

    const contactIds = [training.answererId, training.otherAnswererId].filter((id) => id !== null);
    const contacts = await db.names.findMany({ where: { id: { in: contactIds } } });

    return {
      model: await fillModelText(training.cardId, {
        company: name,
        contact:
          contactIds
            .flatMap((id) => contacts.find((person) => person.id === id)?.name ?? [])
            .join(" or ") || null,
      }),
    };
  },
  tool: false,
});
