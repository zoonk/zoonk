import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { mayUseAi } from "./may-use-ai";

/** Whether this student's work may be read by a model at this moment. */
export const seeAiHelp = defineSchoolRead({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({ workId: uuidSchema() }),
  name: "seeAiHelp",
  output: z.object({ isOn: z.boolean(), schoolId: uuidSchema() }),
  run: async ({ db, now, school }, { workId }) => {
    const { enrollmentId } = await db.work.findUniqueOrThrow({
      select: { enrollmentId: true },
      where: { id: workId },
    });

    return { isOn: await mayUseAi({ db, enrollmentId, now, school }), schoolId: school.id };
  },
  target: ({ workId }) => ({ work: workId }),
});
