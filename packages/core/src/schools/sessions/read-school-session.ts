import "server-only";
import { type SchoolSession, prisma } from "@zoonk/db";
import { digestToken, readSchoolSessionToken } from "./school-session-token";

export type SchoolSessionRow = Pick<
  SchoolSession,
  "deliveryId" | "id" | "keyId" | "kind" | "personId" | "schoolId"
>;

/**
 * Everyone this device has proven it is. A student is one person, and the key that let them in is read with
 * each request, so leaving that class ends it at once.
 */
export async function readSchoolSession(request: Headers): Promise<SchoolSessionRow[]> {
  const token = readSchoolSessionToken(request);

  return token
    ? prisma.schoolSession.findMany({
        select: {
          deliveryId: true,
          id: true,
          keyId: true,
          kind: true,
          personId: true,
          schoolId: true,
        },
        where: { endsAt: { gt: new Date() }, tokenDigest: digestToken(token) },
      })
    : [];
}
