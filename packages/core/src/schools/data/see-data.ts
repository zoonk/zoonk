import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { findPlace } from "../places/find-place";
import { KEPT } from "../places/place-schema";

/** How long the school's records stay, by the rules of its place today. */
export const seeSchoolData = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeSchoolData",
  output: z.object({
    keeps: z.array(
      z.object({
        kind: z.enum(KEPT),
        /** The law that asks for it, when one does. */
        law: z.string().nullable(),
        /** Null for as long as the school uses Zoonk. */
        months: z.number().nullable(),
      }),
    ),
  }),
  run: async ({ school }) => {
    const { keeps } = findPlace({ code: school.place });

    return {
      keeps: KEPT.map((kind) => ({
        kind,
        law: keeps[kind]?.source?.at ?? null,
        months: keeps[kind]?.months ?? null,
      })),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
