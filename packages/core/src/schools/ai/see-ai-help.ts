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
  notOnPhone: "step",
  output: z.object({ isOn: z.boolean(), schoolId: uuidSchema() }),
  run: async ({ db, now, school }, { tool, workId }) => {
    const { enrollmentId } = await db.work.findUniqueOrThrow({
      select: { enrollmentId: true },
      where: { id: workId },
    });

    return { isOn: await mayUseAi({ db, enrollmentId, now, school, tool }), schoolId: school.id };
  },
  target: ({ workId }) => ({ work: workId }),
});
