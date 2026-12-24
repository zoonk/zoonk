import { type TeamsPoint } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";

const MAX_POINTS = 500;
const MAX_WHY = 400;
/** What the history shows of a long list. */
export const SHOWN = 5;

export const pointIdsSchema = z.array(uuidSchema()).min(1).max(MAX_POINTS);

export async function findPoints(
  db: CompanyDb,
  { pointIds, trainingId }: { pointIds: readonly string[]; trainingId: string },
): Promise<TeamsPoint[]> {
  const ids = [...new Set(pointIds)];
  const points = await db.teamsPoint.findMany({ where: { id: { in: ids }, trainingId } });
  return points.length === ids.length ? points : notThere();
}

/**
 * A person decides what happens to something the documents say and the course doesn't, with their name on it:
 * `leftOut` on purpose, `companyPart` when the company does that one itself, `taught` when they read the lesson
 * and it's there, and `open` to look at it again.
 */
export const settlePoints = defineTeamsChange({
  input: z.strictObject({
    as: z.enum(["companyPart", "leftOut", "open", "taught"]),
    pointIds: pointIdsSchema,
    trainingId: uuidSchema(),
    why: z.string().trim().max(MAX_WHY).optional(),
  }),
  name: "settlePoints",
  needs: "writes",
  output: z.object({ settled: z.int() }),
  reach: "company",
  run: async ({ actor, db }, { as, pointIds, trainingId, why }) => {
    const points = await findPoints(db, { pointIds, trainingId });
    const isOpen = as === "open";

    await db.teamsPoint.updateMany({
      data: {
        // Whoever settles it read the new words, so there's nothing left to compare.
        ...(!isOpen && { earlierWords: null }),
        settledById: isOpen ? null : actor.personId,
        state: as,
        why: isOpen ? null : (why ?? null),
      },
      where: { id: { in: points.map(({ id }) => id) } },
    });

    // The page stopped saying these, so once somebody looked there's nothing to keep.
    if (!isOpen) {
      await db.teamsPoint.deleteMany({
        where: { id: { in: points.map(({ id }) => id) }, words: "" },
      });
    }

    return {
      aboutId: trainingId,
      after: { as, points: points.length, ...(why && { why }) },
      before: { said: points.map(({ words }) => words).slice(0, SHOWN) },
      output: { settled: points.length },
    };
  },
  tool: false,
});
