"use server";

import { readTypedCode } from "@zoonk/core/schools/keys/key-code";
import {
  type StudentSignIn,
  findSignInClass,
  signInWithCard,
  signInWithNumber,
} from "@zoonk/core/schools/keys/sign-in-student";
import { endSchoolSession } from "@zoonk/core/schools/sessions/end-school-session";
import { SCHOOL_SESSION_COOKIE } from "@zoonk/core/schools/sessions/school-session-token";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { cookies } from "next/headers";
import { z } from "zod";
import { isDeviceOf, rememberClass } from "./device-classes";

const MAX_GIVEN = 60;
const MAX_LINK = 100;
const MAX_CODE = 20;

/** What a child's screen hears. The token goes in a cookie no script reads, and never in here. */
export type EnterStatus = StudentSignIn["status"];

export async function findClassAction(code: Unchecked<string>) {
  return typeof code === "string" ? findSignInClass(code.slice(0, MAX_CODE)) : null;
}

/** Whoever was in on this device is out first, so nobody's answers are saved as somebody else's. */
async function enter(signIn: StudentSignIn): Promise<EnterStatus> {
  if (signIn.status !== "ready") {
    return signIn.status;
  }

  await endSchoolSession();
  const jar = await cookies();

  jar.set(SCHOOL_SESSION_COOKIE, signIn.token, {
    expires: signIn.endsAt,
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: true,
  });

  return "ready";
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

export async function enterWithNumberAction(
  sent: Unchecked<z.input<typeof numberSchema>>,
): Promise<EnterStatus> {
  const parsed = numberSchema.safeParse(sent);

  if (!parsed.success) {
    return "notFound";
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

export async function enterWithCardAction(
  sent: Unchecked<z.input<typeof cardSchema>>,
): Promise<EnterStatus> {
  const parsed = cardSchema.safeParse(sent);

  if (!parsed.success) {
    return "notFound";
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

/** Ends a child's or a family's session on this device, for whoever is next. */
export async function leaveAction() {
  await endSchoolSession();
  const jar = await cookies();
  jar.delete({ name: SCHOOL_SESSION_COOKIE, path: "/", secure: true });
  return { status: "left" as const };
}
