import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { getFullName } from "../day/shown-name";
import { heldOn } from "../day/their-subjects";
import {
  MAX_HELPER_MINUTES,
  MIN_HELPER_MINUTES,
  readSchoolSettings,
} from "../schools/school-settings";
import { toJson } from "../work/to-json";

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
  notOnPhone: "setup",
  output: settingsSchema,
  run: async ({ db, now, school }) => {
    const { helperMinutes, helperPlaces, helpers } = school.settings;

    const staff = await db.schoolPerson.findMany({
      orderBy: { searchName: "asc" },
      where: { mergedIntoId: null, roles: { some: heldOn(now) } },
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
  notOnPhone: "setup",
  output: z.object({ saved: z.literal(true) }),
  run: async ({ db, now, school }, { helpers, minutes }) => {
    const ids = helpers.map(({ personId }) => personId);

    if (new Set(ids).size !== ids.length) {
      return refuse("twice");
    }

    if (ids.length < FEWEST) {
      return refuse("needsTwo");
    }

    const here = await db.schoolPerson.count({
      where: { id: { in: ids }, roles: { some: heldOn(now) } },
    });

    if (here !== ids.length) {
      return refuse("notHere");
    }

    // Held, so two people changing two things at once don't lose either.
    const [row] = await db.$queryRaw<{ settings: unknown }[]>`
      SELECT settings FROM schools WHERE id = ${school.id}::uuid FOR UPDATE`;

    const before = readSchoolSettings(row?.settings);

    const after = {
      helperMinutes: minutes,
      helperPlaces: Object.fromEntries(
        helpers.flatMap(({ personId, place }) => (place ? [[personId, place]] : [])),
      ),
      helpers: ids,
    };

    await db.school.update({
      data: { settings: toJson({ ...before, ...after }) },
      where: { id: school.id },
    });

    return {
      after,
      before: {
        helperMinutes: before.helperMinutes,
        helperPlaces: before.helperPlaces,
        helpers: before.helpers,
      },
      output: { saved: true as const },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
