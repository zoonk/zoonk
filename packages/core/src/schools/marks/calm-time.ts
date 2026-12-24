import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead } from "../access/define-school-capability";
import { schoolSettingsSchema } from "../schools/school-settings";
import { changeSettings } from "../settings/change-settings";

const inSchool = z.strictObject({ schoolId: uuidSchema() });
const calmTime = schoolSettingsSchema.shape.calmTime.unwrap();

/** The hour shared marks come out. */
export const seeCalmTime = defineSchoolRead({
  area: "settings",
  input: inSchool,
  name: "seeCalmTime",
  notOnPhone: "setup",
  output: z.object({ calmTime }),
  run: async ({ school }) => ({ calmTime: school.settings.calmTime }),
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** What was shared already keeps its hour. */
export const changeCalmTime = defineSchoolChange({
  area: "settings",
  input: inSchool.extend({ calmTime }),
  name: "changeCalmTime",
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db, school }, { calmTime: next }) => {
    const { before } = await changeSettings(db, {
      schoolId: school.id,
      toNext: () => ({ calmTime: next }),
    });

    return { after: { calmTime: next }, before: { calmTime: before.calmTime }, output: {} };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
