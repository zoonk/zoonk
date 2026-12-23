import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";

/** One thing somebody was given: what it is, who gave it and by when. */
export const seeMyWork = defineOwnRead({
  input: z.strictObject({ workId: uuidSchema() }),
  name: "seeMyWork",
  output: z.object({
    doneOn: z.date().nullable(),
    dueOn: z.date().nullable(),
    givenBy: z.string().nullable(),
    id: uuidSchema(),
    kind: z.enum(["training", "situation", "language", "task", "meeting", "news"]),
    language: z.string().nullable(),
    startedOn: z.date().nullable(),
    title: z.string().nullable(),
    words: z.string().nullable(),
  }),
  run: async ({ db }, { workId }) => {
    const work = await db.teamsWork.findFirst({ where: { id: workId } });

    if (!work) {
      return notThere();
    }

    const [assignment, training, situation] = await Promise.all([
      db.teamsAssignment.findFirst({ where: { id: work.assignmentId } }),
      work.trainingId ? db.teamsTraining.findFirst({ where: { id: work.trainingId } }) : null,
      work.situationId ? db.teamsSituation.findFirst({ where: { id: work.situationId } }) : null,
    ]);

    const giver = assignment?.givenById
      ? await db.names.findFirst({ where: { id: assignment.givenById } })
      : null;

    return {
      doneOn: work.doneOn,
      dueOn: work.dueOn,
      givenBy: giver?.name ?? null,
      id: work.id,
      kind: work.kind,
      language: assignment?.language ?? null,
      startedOn: work.startedOn,
      title: training?.title ?? situation?.title ?? null,
      words: assignment?.words ?? null,
    };
  },
});
