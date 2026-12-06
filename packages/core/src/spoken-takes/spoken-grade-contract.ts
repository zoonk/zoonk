import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const disputeIdSchema = uuidSchema()
  .nullable()
  .meta({
    description:
      "Set when the take was heard as wrong and hasn't counted yet: `POST /spoken-takes/{disputeId}/dispute` takes it back when the learner said it right. Null for a right take, or one that already counted or wasn't scored",
  });

/** Marks a restored lesson answer that was a disputed spoken take. */
export const disputedAnswerSchema = z
  .boolean()
  .optional()
  .meta({
    description:
      "Set on a spoken take the learner said they said right (`POST /spoken-takes/{takeId}/dispute`): the screen is answered, but the take counts neither way, so it's no miss, mistake or break in a streak. `checked` and `isCorrect` are false. Always true when present; absent on every other answer",
  });
