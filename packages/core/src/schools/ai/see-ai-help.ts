import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { STUDENT_TOOLS, mayUseAi } from "./may-use-ai";

/** Whether this student's work may be read by a model at this moment, or heard with one of their tools. */
export const seeAiHelp = defineSchoolRead({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({ tool: z.enum(STUDENT_TOOLS).optional(), workId: uuidSchema() }),
  name: "seeAiHelp",
  needsLessons: true,
  output: z.object({
    isOn: z.boolean(),
    /** It's only the month's money that says no. */
    isOver: z.boolean(),
    personId: uuidSchema(),
    schoolId: uuidSchema(),
    /** When they began this work. */
    startedAt: z.date(),
  }),
  run: async ({ db, now, school }, { tool, workId }) => {
    const { enrollmentId, personId, startedAt } = foundRow(
      await db.query.works.findFirst({
        columns: { enrollmentId: true, personId: true, startedAt: true },
        where: { id: workId },
      }),
    );

    const asked = { db, enrollmentId, now, school, tool };
    const isOn = await mayUseAi({ ...asked, startedAt });

    const isOver =
      !isOn && school.aiStop !== null && (await mayUseAi({ ...asked, isSafety: true }));

    return { isOn, isOver, personId, schoolId: school.id, startedAt };
  },
  target: ({ workId }) => ({ work: workId }),
});
