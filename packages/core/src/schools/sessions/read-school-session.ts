import "server-only";
import { type SchoolSession, prisma } from "@zoonk/db";
import { digestToken, readSchoolSessionToken } from "./school-session-token";

export type SchoolSessionRow = Pick<
  SchoolSession,
  "deliveryId" | "id" | "kind" | "personId" | "schoolId"
>;

/**
 * Everyone this device has proven it is. A student is one person, and the enrollment that lets them in is
 * read with each request, so leaving a class ends it at once.
 */
export async function readSchoolSession(request: Headers): Promise<SchoolSessionRow[]> {
  const token = readSchoolSessionToken(request);

  return token
    ? prisma.schoolSession.findMany({
        select: { deliveryId: true, id: true, kind: true, personId: true, schoolId: true },
        where: { endsAt: { gt: new Date() }, tokenDigest: digestToken(token) },
      })
    : [];
}
