import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getRoleAccess } from "../access/roles";
import { getFullName } from "../day/shown-name";
import { liveRole } from "../roles/role-rules";

/** As many as somebody would go and ask. */
const MOST_NAMES = 3;

/** Who here may bring a list of classes, for a teacher who has the files and may not. */
export const seeWhoBrings = defineSchoolRead({
  area: "people",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeWhoBrings",
  output: z.array(z.string()),
  run: async ({ db, now, school }) => {
    const roles = await db.query.schoolRoles.findMany({
      columns: { role: true },
      orderBy: { person: { searchName: "asc" } },
      where: { ...liveRole(now), reach: "school" },
      with: { person: true },
    });

    const names = roles
      .filter(
        ({ role }) => getRoleAccess({ role, roles: school.settings.roles }).people === "change",
      )
      .map(({ person }) => getFullName(person));

    return [...new Set(names)].slice(0, MOST_NAMES);
  },
  target: ({ schoolId }) => ({ ownAt: schoolId }),
});
