import { type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { releaseComparisonSchema } from "../../library/products/release-comparison";
import { type FixScope } from "../_utils/fix-scope";
import { oweRewrites } from "../_utils/owe-rewrites";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { defineFixHandler, idSchema } from "./fix-handler";

const moveSchema = z.object({
  /** What was found when the release's notes were read, so approving never reads them again. */
  comparison: releaseComparisonSchema,
  fromReleaseId: idSchema.nullable(),
  id: idSchema,
  toReleaseId: idSchema,
});

export const releaseMoveSchema = moveSchema.extend({
  model: z.literal("Course"),
  op: z.literal("moveToRelease"),
});

export type ReleaseMove = z.infer<typeof moveSchema>;

export async function resolveReleaseMove(
  db: TransactionClient,
  move: ReleaseMove,
  scope: FixScope,
): Promise<Resolution<z.infer<typeof releaseMoveSchema>>> {
  const course =
    scope.kind === "company"
      ? await db.query.courses.findFirst({
          where: {
            archivedAt: { isNull: true },
            id: move.id,
            organizationId: scope.organizationId,
          },
        })
      : null;

  return course?.productReleaseId === move.fromReleaseId
    ? {
        effects: [],
        ok: true,
        stored: { ...move, model: "Course", op: "moveToRelease" },
        unit: { id: move.id, kind: "course" },
      }
    : refuse("The course already moved to another release.");
}

/** A company's course starts teaching a new release, beside the rewrites of the lessons it changes. */
export const courseRelease = defineFixHandler({
  apply: (tx, _stored, { fixId }) => oweRewrites(tx, fixId),
  audience: "company",
  model: "Course",
  named: ({ id }: ReleaseMove) => id,
  op: "moveToRelease",
  resolve: resolveReleaseMove,
  revert: async () => refuse("The course teaches the new release now. Edit a lesson to change it."),
  stored: releaseMoveSchema,
  table: "courses",
  targets: ({ id }) => [{ id, model: "Course", part: "release" }],
  toProposed: ({ comparison, fromReleaseId, id, toReleaseId }) => ({
    comparison,
    fromReleaseId,
    id,
    toReleaseId,
  }),
});
