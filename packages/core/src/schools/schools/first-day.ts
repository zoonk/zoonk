import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";

const FACES = 5;

const firstDaySchema = z.object({
  /** Who the staff are, for a few faces. */
  faces: z.array(z.string()),
  hasYear: z.boolean(),
  needsAgreement: z.boolean(),
  staff: z.number(),
  students: z.number(),
});

export type FirstDay = z.output<typeof firstDaySchema>;

/** What's still to do before a school runs by itself, each gone once it's done. */
export const seeFirstDay = defineSchoolRead({
  area: "settings",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeFirstDay",
  output: firstDaySchema,
  run: async ({ actor, db, school }) => {
    const working = { id: { not: actor.personId }, roles: { some: { endsAt: null } } };

    const people = await db.schoolPerson.findMany({
      orderBy: { searchName: "asc" },
      select: { familyName: true, givenName: true },
      take: FACES,
      where: working,
    });

    return {
      faces: people.map(({ familyName, givenName }) =>
        [givenName, familyName].filter(Boolean).join(" "),
      ),
      hasYear: (await db.schoolYear.count({ where: { state: "open" } })) > 0,
      needsAgreement: !school.isConfirmed && (await db.schoolAgreement.count()) === 0,
      staff: await db.schoolPerson.count({ where: working }),
      students: await db.enrollment.count({ where: { endsOn: null } }),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
