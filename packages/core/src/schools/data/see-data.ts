import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { toFullName } from "../keys/key-students";
import { findPlace } from "../places/find-place";
import { KEPT } from "../places/place-file-schema";
import { heldNow } from "./hold-records";

/** How long the school's records stay, by the rules of its place today. */
export const seeSchoolData = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeSchoolData",
  notOnPhone: "records",
  output: z.object({
    /** What can't be deleted yet, the first to end first. Null for whoever can't hold any. */
    holds: z
      .array(
        z.object({
          askedBy: z.string(),
          id: uuidSchema(),
          /** Null for the whole school. */
          name: z.string().nullable(),
          until: z.iso.date(),
        }),
      )
      .nullable(),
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
  run: async ({ db, may, now, school }) => {
    const holds = may("change", "exports")
      ? await db.recordHold.findMany({
          include: { person: true },
          orderBy: { until: "asc" },
          where: heldNow(now),
        })
      : null;

    const { keeps } = findPlace({ code: school.place });

    return {
      holds:
        holds?.map(({ askedBy, id, person, until }) => ({
          askedBy,
          id,
          name: person && toFullName(person),
          until: toIsoDay(until),
        })) ?? null,
      keeps: KEPT.map((kind) => ({
        kind,
        law: keeps[kind]?.source?.at ?? null,
        months: keeps[kind]?.months ?? null,
      })),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
