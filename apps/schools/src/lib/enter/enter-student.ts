import "server-only";
import { readTypedCode } from "@zoonk/core/schools/keys/key-code";
import {
  type StudentSignIn,
  signInWithCard,
  signInWithNumber,
} from "@zoonk/core/schools/keys/sign-in-student";
import { studentCodeSchema } from "@zoonk/core/schools/keys/sign-in-tasks";
import { type StudentCodeAnswer, passStudentDoor } from "@zoonk/core/schools/keys/student-door";
import { z } from "zod";
import { hasDeviceClasses, isDeviceOf, rememberClass } from "../device-classes";
import { keepSession } from "./keep-session";

const MAX_GIVEN = 60;
const MAX_LINK = 100;
const MAX_CODE = 20;

type Entered = { status: StudentSignIn["status"] };

async function enter(signIn: StudentSignIn): Promise<Entered> {
  if (signIn.status === "ready") {
    await keepSession(signIn);
  }

  return { status: signIn.status };
}

const numberSchema = z.strictObject({
  classCode: z
    .string()
    .max(MAX_CODE)
    .transform((typed) => readTypedCode(typed)),
  given: z.string().max(MAX_GIVEN),
  isSharedDevice: z.boolean().nullable(),
  number: z.int().positive(),
});
export type SentNumber = z.input<typeof numberSchema>;

export async function enterWithNumber(sent: unknown): Promise<Entered> {
  const parsed = numberSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "notFound" };
  }

  const { classCode } = parsed.data;
  const isShared = parsed.data.isSharedDevice ?? ((await isDeviceOf(classCode)) || null);
  const signIn = await signInWithNumber({ ...parsed.data, isSharedDevice: isShared });

  if (signIn.status === "ready" && isShared !== false) {
    await rememberClass(classCode);
  }

  return enter(signIn);
}

const cardSchema = z.strictObject({
  isSharedDevice: z.boolean().nullable(),
  link: z.string().max(MAX_LINK),
});
export type SentCard = z.input<typeof cardSchema>;

export async function enterWithCard(sent: unknown): Promise<Entered> {
  const parsed = cardSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "notFound" };
  }

  const { link } = parsed.data;
  const first = await signInWithCard(parsed.data);

  // A device its class already shares doesn't ask whose it is.
  const isKnown =
    first.session.status === "askDevice" &&
    first.classCode !== null &&
    (await isDeviceOf(first.classCode));

  const { classCode, session } = isKnown
    ? await signInWithCard({ isSharedDevice: true, link })
    : first;

  if (session.status === "ready" && classCode && parsed.data.isSharedDevice !== false) {
    await rememberClass(classCode);
  }

  return enter(session);
}

export type SentStudentCode = z.input<typeof studentCodeSchema>;

export async function enterWithEmail(
  sent: unknown,
): Promise<Exclude<StudentCodeAnswer, { status: "ready" }> | { status: "ready" }> {
  const parsed = studentCodeSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "wrong" };
  }

  // A tablet classes share doesn't ask whose it is.
  const isSharedDevice = parsed.data.isSharedDevice ?? ((await hasDeviceClasses()) || null);
  const answer = await passStudentDoor({ ...parsed.data, isSharedDevice });

  if (answer.status !== "ready") {
    return answer;
  }

  await keepSession(answer);
  return { status: "ready" };
}
