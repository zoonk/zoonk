import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { findGiven } from "./given";

const MAX_WORDS = 600;

/**
 * One tap at the end of a course. It stays with them: the company sees how it went for five people or more. A
 * sentence goes to whoever keeps the course, with no name.
 */
export const sayItHelped = defineOwnChange({
  input: z.strictObject({
    givenId: uuidSchema(),
    helped: z.boolean(),
    words: z.string().trim().min(1).max(MAX_WORDS).optional(),
  }),
  name: "sayItHelped",
  output: z.object({ helped: z.boolean() }),
  run: async ({ db }, { givenId, helped, words }) => {
    const given = await findGiven(db, givenId);
    const trainingId = given?.training.id;
    const workId = given?.work?.id ?? null;

    const last = trainingId
      ? await db.teamsOwnPart.findFirst({
          orderBy: [{ position: "desc" }],
          where: { trainingId, workId },
        })
      : null;

    if (!given) {
      return notThere();
    }

    if (!last) {
      return refuse("notStarted");
    }

    await db.teamsOwnPart.updateMany({ data: { helped }, where: { id: last.id } });

    if (words) {
      await db.teamsNote.create({
        data: {
          kind: "feedback",
          showsName: false,
          toId: given.training.keeperId,
          trainingId,
          words,
        },
      });
    }

    return { helped };
  },
});
