import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead } from "../access/define-school-capability";
import { schoolSettingsSchema } from "../schools/school-settings";
import { changeSettings } from "../settings/change-settings";

const inSchool = z.strictObject({ schoolId: uuidSchema() });
const quietHours = schoolSettingsSchema.shape.quietHours.unwrap();

/** When a family's phone stays quiet, by the school's clock. */
export const seeQuietHours = defineSchoolRead({
  area: "settings",
  input: inSchool,
  name: "seeQuietHours",
  notOnPhone: "setup",
  output: z.object({ quietHours }),
  run: async ({ school }) => ({ quietHours: school.settings.quietHours }),
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** What waits for the morning already is looked at again then, by the hours the school has by that time. */
export const changeQuietHours = defineSchoolChange({
  area: "settings",
  input: inSchool.extend({ quietHours }),
  name: "changeQuietHours",
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db, school }, { quietHours: next }) => {
    const { before } = await changeSettings(db, {
      schoolId: school.id,
      toNext: () => ({ quietHours: next }),
    });

    return { after: { quietHours: next }, before: { quietHours: before.quietHours }, output: {} };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
