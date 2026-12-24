import "server-only";
import { prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { getSchoolCaller } from "../access/who";
import { digestToken, readSchoolSessionToken } from "./school-session-token";

/** Ends this device's session, whoever it proved it was. */
export async function endSchoolSession(): Promise<void> {
  const token = readSchoolSessionToken(await headers());

  if (token) {
    await prisma.schoolSession.deleteMany({ where: { tokenDigest: digestToken(token) } });
  }
}

/** Ends every session of whoever this is, on every device: a lost phone opens nothing anymore. */
export async function endEverySession(): Promise<boolean> {
  const caller = await getSchoolCaller();

  if (!caller) {
    return false;
  }

  await (caller.kind === "adult"
    ? prisma.session.deleteMany({ where: { userId: caller.userId } })
    : prisma.schoolSession.deleteMany({
        where: { OR: caller.places.map(({ personId, schoolId }) => ({ personId, schoolId })) },
      }));

  return true;
}

/** Sessions past their end already open nothing. This only takes them out. */
export async function purgeEndedSchoolSessions(now: Date): Promise<number> {
  const { count } = await prisma.schoolSession.deleteMany({ where: { endsAt: { lt: now } } });
  return count;
}
