import "server-only";
import { z } from "zod";
import { sixDigitsSchema } from "../access/sent-code";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { joinSchool, seeInvitation } from "./join-school";

const MAX_SENT = 100;

/** A printed code as it was typed, or what the square or the email's link holds. */
const proof = z
  .union([
    z.strictObject({ code: z.string().max(MAX_SENT) }),
    z.strictObject({ link: z.string().max(MAX_SENT) }),
  ])
  .meta({ id: "InvitationProof" });

export const openInvitation = defineSchoolTask({
  beforeSignIn: true,
  input: z.strictObject({ proof }),
  name: "openInvitation",
  output: z.object({
    /** Adults see whose family they're in. */
    children: z.array(z.object({ name: z.string(), relation: z.string() })),
    /** This account is already that person here, so there's nothing to join. */
    isIn: z.boolean(),
    isSignedIn: z.boolean(),
    person: z.string(),
    roles: z.array(z.object({ name: z.string().nullable(), role: z.string() })),
    school: z.object({
      color: z.string().nullable(),
      crestUrl: z.string().nullable(),
      name: z.string(),
    }),
  }),
  run: async (sent) => {
    const seen = await seeInvitation(sent.proof);

    return seen.status === "ready"
      ? { data: seen.invitation, status: "ready" }
      : toTaskAnswer(seen);
  },
});

export const acceptInvitation = defineSchoolTask({
  input: z.strictObject({
    /** What the school sent to the invited person's own phone or address, once it asked for one. */
    code: sixDigitsSchema.nullable(),
    proof,
  }),
  name: "acceptInvitation",
  output: z.object({
    /** Null while a code is still needed. */
    schoolId: z.string().nullable(),
    /** Where the code went, when one is needed. */
    sentTo: z.string().nullable(),
  }),
  run: async (sent) => {
    const joined = await joinSchool(sent.proof, sent.code);

    if (joined.status === "codeNeeded") {
      return { data: { schoolId: null, sentTo: joined.sentTo }, status: "ready" };
    }

    return joined.status === "ready"
      ? { data: { schoolId: joined.schoolId, sentTo: null }, status: "ready" }
      : toTaskAnswer(joined);
  },
});
