import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import { type HelperAddress, readHelperAddress } from "../safety/helper-address";
import { TOWN_ROLE } from "./role-list";
import { liveRole } from "./role-rules";

const DECIDERS = ["principal", "teacherAlone", TOWN_ROLE];
const MOST_EMAILS = 3;

/**
 * Where to write to whoever decides for a school or a town: the accounts of those who run it, the first ones who
 * came in. Empty where nobody did.
 */
export async function findDeciders(schoolId: string): Promise<HelperAddress[]> {
  const personIds = await workInSchool(schoolId, async ({ db: client }) => {
    const roles = await client
      .select({ personId: tables.schoolRoles.personId })
      .from(tables.schoolRoles)
      .where(
        matching.schoolRoles({
          ...liveRole(new Date()),
          reach: { in: ["network", "school"] },
          role: { in: DECIDERS },
        }),
      );

    return roles.map(({ personId }) => personId);
  });

  const logins = await db.query.schoolLogins.findMany({
    columns: { personId: true },
    limit: MOST_EMAILS,
    orderBy: { createdAt: "asc" },
    where: { personId: { in: personIds ?? [] }, schoolId },
  });

  const found = await Promise.all(
    logins.map(({ personId }) => readHelperAddress({ personId, schoolId })),
  );

  return found.filter((address) => address !== null);
}
