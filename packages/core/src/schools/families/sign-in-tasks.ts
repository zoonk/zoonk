import "server-only";
import { z } from "zod";
import { sixDigitsSchema } from "../access/sent-code";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { startedSessionSchema, toStartedSession } from "../sessions/session-contract";
import { askFamilyCode, passFamilyCode } from "./family-code";

const MAX_LINK = 120;

/** What a message's address holds. An old one still says where to send a code. */
const link = z.string().max(MAX_LINK);

export const askForFamilyCode = defineSchoolTask({
  beforeSignIn: true,
  input: z.strictObject({ link }),
  name: "askForFamilyCode",
  output: z.object({ sentTo: z.string() }),
  run: async (asked) => {
    const answer = await askFamilyCode(asked.link);

    return answer.status === "sent"
      ? { data: { sentTo: answer.sentTo }, status: "ready" }
      : toTaskAnswer(answer);
  },
});

/** Refused with `adultSignedIn` when an account is signed in and nobody said the children go to it. */
export const signInFamily = defineSchoolTask({
  beforeSignIn: true,
  input: z.strictObject({ code: sixDigitsSchema, joinsAccount: z.boolean(), link }),
  name: "signInFamily",
  output: z.object({
    /** Null when the children joined the account that's signed in. */
    session: startedSessionSchema.nullable(),
  }),
  run: async (proof) => {
    const answer = await passFamilyCode(proof);

    if (answer.status === "joined") {
      return { data: { session: null }, status: "ready" };
    }

    return answer.status === "ready"
      ? { data: { session: toStartedSession(answer) }, status: "ready" }
      : toTaskAnswer(answer);
  },
});
