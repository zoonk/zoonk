import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";

const firstDaySchema = z.object({
  hasYear: z.boolean(),
  /** Accepted, and our team hasn't said yes yet. */
  isChecking: z.boolean(),
  /** A teacher alone, whose class of first names needs nobody's signature. */
  isSolo: z.boolean(),
  needsAgreement: z.boolean(),
  /** The last list came in with first names only, and now the school may keep the rest of it. */
  needsRest: z.boolean(),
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
  run: async ({ db, school }) => {
    const { confirmedAt } = await db.school.findUniqueOrThrow({
      select: { confirmedAt: true },
      where: { id: school.id },
    });

    const lastList = await db.schoolImport.findFirst({
      orderBy: { savedAt: "desc" },
      select: { savedAt: true },
      where: { state: "saved" },
    });

    const isAccepted = (await db.schoolAgreement.count({ where: { refusedAt: null } })) > 0;

    return {
      hasYear: (await db.schoolYear.count({ where: { state: "open" } })) > 0,
      isChecking: !school.isConfirmed && isAccepted,
      isSolo: school.kind === "solo",
      needsAgreement: !school.isConfirmed && !isAccepted,
      needsRest: Boolean(
        school.keepsRecords && confirmedAt && lastList?.savedAt && lastList.savedAt < confirmedAt,
      ),
      students: await db.enrollment.count({ where: { endsOn: null } }),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
