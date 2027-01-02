import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { oweMessage } from "../messages/owe-message";
import { withQuestion } from "../trainings/answer-question";
import { changeBrief, readBrief } from "../trainings/brief";
import { lockTraining } from "../trainings/lock-training";
import { sendQuestion } from "./send-question";

export const askColleague = defineTeamsChange({
  input: z.strictObject({
    personId: uuidSchema(),
    questionId: uuidSchema(),
    trainingId: uuidSchema(),
  }),
  name: "askColleague",
  needs: "writes",
  output: z.object({ asked: z.string() }),
  reach: "company",
  run: async ({ actor, tx }, { personId, questionId, trainingId }) => {
    const { organizationId } = actor;
    const training = await lockTraining(tx, { organizationId, trainingId });
    const question = readBrief(training?.brief).questions.find(({ id }) => id === questionId);

    if (!question || question.answer !== null) {
      return notThere();
    }

    const sent = await sendQuestion(tx, {
      fromId: actor.personId,
      organizationId,
      toId: personId,
      trainingId,
      words: question.question,
    });

    if (!sent) {
      return notThere();
    }

    const { isNew, noteId, to } = sent;

    if (isNew) {
      await changeBrief(tx, {
        change: (brief) => withQuestion(brief, { change: { noteId }, questionId }),
        organizationId,
        trainingId,
      });

      await oweMessage(tx, { about: noteId, kind: "question", personId });
    }

    return {
      aboutId: trainingId,
      after: { asked: to, question: question.question },
      before: null,
      isRepeat: !isNew,
      output: { asked: to },
    };
  },
  tool: false,
});
