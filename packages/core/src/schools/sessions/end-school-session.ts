import "server-only";
import { prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { digestToken, readSchoolSessionToken } from "./school-session-token";

/** Ends this device's session, whoever it proved it was. */
export async function endSchoolSession(): Promise<void> {
  const token = readSchoolSessionToken(await headers());

  if (token) {
    await prisma.schoolSession.deleteMany({ where: { tokenDigest: digestToken(token) } });
  }
}

/** Sessions past their end already open nothing. This only takes them out. */
export async function purgeEndedSchoolSessions(now: Date): Promise<number> {
  const { count } = await prisma.schoolSession.deleteMany({ where: { endsAt: { lt: now } } });
  return count;
}
