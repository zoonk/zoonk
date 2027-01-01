import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { sixDigitsSchema } from "../access/sent-code";
import { typedAddressSchema } from "../access/typed-address-schema";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { endEverySession, endSchoolSession } from "../sessions/end-school-session";
import { startedSessionSchema, toStartedSession } from "../sessions/session-contract";
import { SIGN_IN_WAYS } from "./grade-way";
import { readTypedCode } from "./key-code";
import { findSignInClass, signInWithCard, signInWithNumber } from "./sign-in-student";
import { askAtStudentDoor, passStudentDoor } from "./student-door";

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
    /** Somebody in it gets in with an email of their own. */
    hasEmails: z.boolean(),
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

/** Ready for an email no school has too, so a screen says "if your school has it". */
export const askForStudentCode = defineSchoolTask({
  beforeSignIn: true,
  input: typedAddressSchema,
  name: "askForStudentCode",
  output: z.object({}),
  run: async (typed) => {
    const { status } = await askAtStudentDoor(typed);
    return status === "sent" ? { data: {}, status: "ready" } : toTaskAnswer({ status });
  },
});

/** The code sent to a student's own email, with what they answered once it was right. */
export const studentCodeSchema = typedAddressSchema.extend({
  code: sixDigitsSchema,
  isSharedDevice,
  /** The school they picked. Null until they're asked. */
  schoolId: uuidSchema().nullable(),
});

const doorSchoolSchema = z
  .object({
    color: z.string().nullable(),
    crestUrl: z.string().nullable(),
    id: z.string(),
    name: z.string(),
  })
  .meta({ id: "StudentsSchool" });

/**
 * Refused with `askDevice` once the code was right, as a card is. The same code goes on with whose device it is, and
 * with the school when there's more than one.
 */
export const signInStudentByEmail = defineSchoolTask({
  beforeSignIn: true,
  input: studentCodeSchema,
  name: "signInStudentByEmail",
  output: z.object({
    /** The schools to pick from. Empty once there's a session. */
    schools: z.array(doorSchoolSchema),
    session: startedSessionSchema.nullable(),
  }),
  run: async (sent) => {
    const answer = await passStudentDoor(sent);

    if (answer.status === "pickSchool") {
      return { data: { schools: answer.schools, session: null }, status: "ready" };
    }

    return answer.status === "ready"
      ? { data: { schools: [], session: toStartedSession(answer) }, status: "ready" }
      : toTaskAnswer(answer);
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
