import { randomUUID } from "node:crypto";
import { type BrowserContext } from "@playwright/test";
import { prisma } from "@zoonk/db";
import {
  SCHOOL_SESSION_COOKIE,
  digestToken,
} from "../../../packages/core/src/schools/sessions/school-session-token";

const FAR = new Date("2099-01-01");

/** Signs a student in on this device, as their class's code, card or picture would. */
export async function signInStudent({
  baseURL,
  context,
  personId,
  schoolId,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  personId: string;
  schoolId: string;
}): Promise<void> {
  const token = randomUUID();

  await prisma.schoolSession.create({
    data: { endsAt: FAR, kind: "student", personId, schoolId, tokenDigest: digestToken(token) },
  });

  await context.addCookies([
    {
      httpOnly: true,
      name: SCHOOL_SESSION_COOKIE,
      secure: true,
      url: (baseURL ?? "").replace("http:", "https:"),
      value: token,
    },
  ]);
}
