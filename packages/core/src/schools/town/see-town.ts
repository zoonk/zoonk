import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { readPlaceNames } from "./around-town";
import { AFTER_TOWN, readAfterTown } from "./town-plan";

const outputSchema = z.object({
  /** Towns that want this school, and the ones it said no to or left. */
  asks: z.array(
    z.object({
      /** Empty for one it left. */
      askedByName: z.string(),
      saidNo: z.boolean(),
      /** Somebody here said yes, and it waits for the town's office to let them in. */
      saidYes: z.boolean(),
      townId: z.string(),
      townName: z.string(),
    }),
  ),
  /** It pays by card for itself, which joining a town doesn't end. */
  paysByCard: z.boolean(),
  /** The one it's in, with what the school has only through it. */
  town: z
    .object({
      /** What the school has if it leaves. */
      afterwards: z.enum(AFTER_TOWN),
      confirms: z.boolean(),
      id: z.string(),
      name: z.string(),
    })
    .nullable(),
});

export type SeenTown = z.output<typeof outputSchema>;

/** The town a school is in or was asked by, for whoever may answer. */
export const seeTown = defineSchoolRead({
  area: "roles",
  complete: async (seen) => {
    const names = await readPlaceNames(seen.asks.map(({ townId }) => townId));

    return {
      ...seen,
      asks: seen.asks.map((ask) => ({ ...ask, townName: names.get(ask.townId) ?? "" })),
    };
  },
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeTown",
  output: outputSchema,
  run: async ({ db, school }) => {
    const [asks, own] = await Promise.all([
      db.query.schoolTownAsks.findMany({
        orderBy: { askedAt: "asc" },
        where: { schoolId: school.id },
      }),
      db.query.schools.findFirst({
        columns: { confirmedAt: true, daysAfterTownAt: true },
        where: { id: school.id },
      }),
    ]);

    // An account that's gone said nothing that still counts.
    const saidYes = await db.query.schoolLogins.findMany({
      columns: { userId: true },
      where: { userId: { in: asks.flatMap(({ acceptedById }) => acceptedById ?? []) } },
    });

    const { networkName, parentId, plan } = school;

    return {
      asks: asks.map(({ acceptedById, askedByName, refusedAt, townId }) => ({
        askedByName,
        saidNo: refusedAt !== null,
        saidYes: saidYes.some(({ userId }) => userId === acceptedById),
        townId,
        townName: "",
      })),
      paysByCard: plan.isCard && plan.state === "active",
      town:
        parentId && networkName
          ? {
              afterwards: readAfterTown({
                daysAfterTownAt: own?.daysAfterTownAt ?? null,
                plan,
                townId: parentId,
              }),
              confirms: school.isConfirmed && !own?.confirmedAt,
              id: parentId,
              name: networkName,
            }
          : null,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
