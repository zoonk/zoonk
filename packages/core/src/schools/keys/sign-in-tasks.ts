import "server-only";
import { z } from "zod";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { endEverySession, endSchoolSession } from "../sessions/end-school-session";
import { startedSessionSchema, toStartedSession } from "../sessions/session-contract";
import { SIGN_IN_WAYS } from "./grade-way";
import { readTypedCode } from "./key-code";
import { findSignInClass, signInWithCard, signInWithNumber } from "./sign-in-student";

const MAX_CODE = 20;
const MAX_GIVEN = 60;
const MAX_LINK = 100;

const codeSchema = z
  .string()
  .max(MAX_CODE)
  .transform((typed) => readTypedCode(typed));

/** Null asks: an older student is then refused with `askDevice` once their card was right. */
const isSharedDevice = z.boolean().nullable();

/** What a class's code opens: whose class it is and its numbers, never a name. */
export const findClass = defineSchoolTask({
  beforeSignIn: true,
  input: z.strictObject({ code: codeSchema }),
  name: "findClass",
  output: z.object({
    code: z.string(),
    name: z.string(),
    /** Each number in the class, and how that child goes on. */
    numbers: z.array(z.object({ number: z.int(), way: z.enum(SIGN_IN_WAYS) })),
    school: z.object({
      color: z.string().nullable(),
      crestUrl: z.string().nullable(),
      name: z.string(),
    }),
  }),
  run: async ({ code }) => {
    const found = await findSignInClass(code);

    if (found === "schoolLeft") {
      return { reason: found, status: "refused" };
    }

    return found ? { data: found, status: "ready" } : { status: "notFound" };
  },
});

export const signInWithPictures = defineSchoolTask({
  beforeSignIn: true,
  input: z.strictObject({
    classCode: codeSchema,
    /** Pictures by name with a space between, in the order they were tapped, or the code on their card. */
    given: z.string().max(MAX_GIVEN),
    isSharedDevice,
    number: z.int().positive(),
  }),
  name: "signInWithPictures",
  output: startedSessionSchema,
  run: async (sent) => {
    const session = await signInWithNumber(sent);

    return session.status === "ready"
      ? { data: toStartedSession(session), status: "ready" }
      : toTaskAnswer(session);
  },
});

export const signInWithScan = defineSchoolTask({
  beforeSignIn: true,
  input: z.strictObject({
    isSharedDevice,
    /** What the square on their card holds. */
    link: z.string().max(MAX_LINK),
  }),
  name: "signInWithScan",
  output: startedSessionSchema.extend({
    /** The class this device can remember, when the class has a code. */
    classCode: z.string().nullable(),
  }),
  run: async (sent) => {
    const { classCode, session } = await signInWithCard(sent);

    return session.status === "ready"
      ? { data: { ...toStartedSession(session), classCode }, status: "ready" }
      : toTaskAnswer(session);
  },
});

/** Ends a child's or a family's session on this device. An adult's is their Zoonk account's to end. */
export const leaveDevice = defineSchoolTask({
  beforeSignIn: true,
  input: z.strictObject({}),
  name: "leaveDevice",
  output: z.object({}),
  run: async () => {
    await endSchoolSession();
    return { data: {}, status: "ready" };
  },
});

export const signOutEverywhere = defineSchoolTask({
  input: z.strictObject({}),
  name: "signOutEverywhere",
  output: z.object({}),
  run: async () =>
    (await endEverySession()) ? { data: {}, status: "ready" } : { status: "signedOut" },
});
