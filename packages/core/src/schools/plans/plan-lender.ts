import "server-only";
import { db } from "@zoonk/db";
import { sumStudents } from "../staff/customer-row";

/**
 * What a contract's page needs from around a school: who it's in, and for a network how many schools and
 * students it has. Other schools' own rows, so only as counts and a name.
 */
export async function readPlanSurroundings(schoolId: string) {
  const school = await db.query.schools.findFirst({
    columns: {},
    where: { id: schoolId },
    with: {
      parent: { columns: { id: true, name: true } },
      schools: { columns: { id: true, monthlyUse: true } },
    },
  });

  return {
    /** Only in the schools a contract covers, or in all of them when it names none. */
    countInside: (coveredIds: readonly string[]) => sumStudents(school?.schools ?? [], coveredIds),
    networkName: school?.parent?.name ?? null,
    schoolCount: school?.schools.length ?? 0,
  };
}
