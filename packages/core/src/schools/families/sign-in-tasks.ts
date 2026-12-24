import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { sixDigitsSchema } from "../access/sent-code";
import { type TaskAnswer, defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { startedSessionSchema, toStartedSession } from "../sessions/session-contract";
import { askFamilyCode, passFamilyCode } from "./family-code";
import { askAtFamilyDoor, passFamilyDoor, takesPhones } from "./family-door";
import { type FamilyCodeAnswer } from "./open-family-page";

const MAX_LINK = 120;
const MAX_ADDRESS = 200;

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

const signedIn = z.object({
  /** Null when the children joined the account that's signed in. */
  session: startedSessionSchema.nullable(),
});

function toSignedIn(answer: FamilyCodeAnswer): TaskAnswer<z.input<typeof signedIn>> {
  if (answer.status === "joined") {
    return { data: { session: null }, status: "ready" };
  }

  return answer.status === "ready"
    ? { data: { session: toStartedSession(answer) }, status: "ready" }
    : toTaskAnswer(answer);
}

const linkCodeSchema = z.strictObject({ code: sixDigitsSchema, joinsAccount: z.boolean(), link });

/**
 * Refused with `adultSignedIn` when an account is signed in and nobody said the children go to it, and with
 * `otherPerson` when that account is already somebody else at the school. The same code then opens the page once
 * that account is signed out here.
 */
export const signInFamily = defineSchoolTask({
  beforeSignIn: true,
  input: linkCodeSchema,
  name: "signInFamily",
  output: signedIn,
  run: async (proof) => toSignedIn(await passFamilyCode(proof)),
});

/** What a family with no message types, and a new id of the device's own each time somebody starts. */
export const typedAddressSchema = z.strictObject({
  address: z.string().trim().min(1).max(MAX_ADDRESS),
  attemptId: uuidSchema(),
});

const typedCodeSchema = typedAddressSchema.extend({
  code: sixDigitsSchema,
  joinsAccount: z.boolean(),
});

/** A code with what it was asked for by: a message's link, or a phone or email. */
export const familyCodeSchema = z.union([linkCodeSchema, typedCodeSchema]);

/** What to ask a family for before anybody is signed in. */
export const seeFamilyDoor = defineSchoolTask({
  beforeSignIn: true,
  input: z.strictObject({}),
  name: "seeFamilyDoor",
  output: z.object({
    /** False asks only for an email: no code goes to a phone yet. */
    takesPhones: z.boolean(),
  }),
  run: async () => ({ data: { takesPhones: takesPhones() }, status: "ready" }),
});

/** Ready for an address no school has too, so a screen says "if your school has it". */
export const askForCodeByAddress = defineSchoolTask({
  beforeSignIn: true,
  input: typedAddressSchema,
  name: "askForCodeByAddress",
  output: z.object({}),
  run: async (typed) => {
    const { status } = await askAtFamilyDoor(typed);
    return status === "sent" ? { data: {}, status: "ready" } : toTaskAnswer({ status });
  },
});

/** The same as `signInFamily`, for whoever typed their phone or email. */
export const signInFamilyByAddress = defineSchoolTask({
  beforeSignIn: true,
  input: typedCodeSchema,
  name: "signInFamilyByAddress",
  output: signedIn,
  run: async (proof) => toSignedIn(await passFamilyDoor(proof)),
});
