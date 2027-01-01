import "server-only";
import { matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { getFullName } from "../day/shown-name";
import { startTellingHelpers } from "../due/start-due-work";
import { liveRole } from "../roles/role-rules";
import {
  MAX_HELPER_MINUTES,
  MIN_HELPER_MINUTES,
  type SchoolSettings,
} from "../schools/school-settings";
import { changeSettings } from "../settings/change-settings";
import { moveAsks } from "./open-asks";

/** No student account opens before the school has named them. */
const FEWEST = 2;
const MOST = 8;
const MAX_PLACE = 80;

const helperSchema = z.strictObject({
  personId: uuidSchema(),
  place: z.string().trim().max(MAX_PLACE),
});

const inSchool = z.strictObject({ schoolId: uuidSchema() });

const settingsSchema = z.object({
  helpers: z.array(z.object({ personId: z.string(), place: z.string() })),
  minutes: z.int(),
  /** Everyone who works there now. */
  staff: z.array(z.object({ name: z.string(), personId: z.string() })),
});

export type HelperSettings = z.output<typeof settingsSchema>;

/** Who answers when a student asks for a person, and who could. */
export const seeHelperSettings = defineSchoolRead({
  area: "settings",
  input: inSchool,
  name: "seeHelperSettings",
  output: settingsSchema,
  run: async ({ db, now, school }) => {
    const { helperMinutes, helperPlaces, helpers } = school.settings;

    const staff = await db.query.schoolPeople.findMany({
      orderBy: { searchName: "asc" },
      where: { mergedIntoId: { isNull: true }, roles: liveRole(now) },
    });

    const isHere = new Set(staff.map(({ id }) => id));

    return {
      helpers: helpers
        .filter((id) => isHere.has(id))
        .map((personId) => ({ personId, place: helperPlaces[personId] ?? "" })),
      minutes: helperMinutes,
      staff: staff.map((person) => ({ name: getFullName(person), personId: person.id })),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

function toFields({ helperMinutes, helperPlaces, helpers }: SchoolSettings) {
  return { helperMinutes, helperPlaces, helpers };
}

export const changeHelpers = defineSchoolChange({
  alsoChanges: ["keys", "people"],
  area: "settings",
  input: inSchool.extend({
    helpers: z.array(helperSchema).max(MOST),
    minutes: z.int().min(MIN_HELPER_MINUTES).max(MAX_HELPER_MINUTES),
  }),
  name: "changeHelpers",
  // Whoever is named reads what students ask for, the one naming included.
  needsSecondStep: () => true,
  output: z.object({ saved: z.literal(true) }),
  run: async ({ db, now, school }, { helpers, minutes }) => {
    // The two our team approved are the only ones there, and another one is another request.
    if (school.kind === "solo") {
      return refuse("notYours");
    }

    const ids = helpers.map(({ personId }) => personId);

    if (new Set(ids).size !== ids.length) {
      return refuse("twice");
    }

    if (ids.length < FEWEST) {
      return refuse("needsTwo");
    }

    const here = await db.$count(
      tables.schoolPeople,
      matching.schoolPeople({ id: { in: [...ids] }, roles: liveRole(now) }),
    );

    if (here !== ids.length) {
      return refuse("notHere");
    }

    const { after, before } = await changeSettings(db, {
      schoolId: school.id,
      toNext: () => ({
        helperMinutes: minutes,
        helperPlaces: Object.fromEntries(
          helpers.flatMap(({ personId, place }) => (place ? [[personId, place]] : [])),
        ),
        helpers: ids,
      }),
    });

    await moveAsks({ db, now });

    return { after: toFields(after), before: toFields(before), output: { saved: true as const } };
  },
  starts: () => startTellingHelpers(),
  target: ({ schoolId }) => ({ school: schoolId }),
});
