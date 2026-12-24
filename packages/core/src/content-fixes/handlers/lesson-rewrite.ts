import { type TransactionClient, and, sql } from "@zoonk/db";
import { z } from "zod";
import { type FixScope } from "../_utils/fix-scope";
import { oweRewrites } from "../_utils/owe-rewrites";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { defineFixHandler, idSchema } from "./fix-handler";

export const rewriteSourceSchema = z.object({
  id: idSchema,
  /** A team's document names itself nowhere: a proposal's words reach the tools members connect. */
  kind: z.enum(["document", "release", "teamDocument"]),
  /** What it changed to, so each change is asked about once. */
  version: z.string(),
});

const rewriteSchema = z.object({
  id: idSchema,
  source: rewriteSourceSchema,
  /** What changes for this lesson, in one line, when that's known. */
  why: z.string().nullable(),
});

const storedSchema = rewriteSchema.extend({
  /** The company's own last change to it, which writing it again replaces. */
  editId: idSchema.nullable(),
  model: z.literal("Lesson"),
  op: z.literal("rewrite"),
});

type LessonRewrite = z.infer<typeof rewriteSchema>;
type Stored = z.infer<typeof storedSchema>;

/** The company's last change to the lesson, unless it was written again since. */
async function findCompanyEdit(db: TransactionClient, id: string): Promise<string | null> {
  const last = await db.orm.public.ContentFix.where((row) =>
    and(
      row.organizationId.isNotNull(),
      row.status.eq("applied"),
      row.unit.eq("lesson"),
      row.unitId.eq(id),
    ),
  )
    .orderBy((row) => row.decidedAt.desc())
    .first();

  const ops = z.array(z.object({ op: z.string() })).parse(last?.changes ?? []);
  return last && ops.every(({ op }) => op !== "rewrite") ? last.id : null;
}

export async function resolveLessonRewrite(
  db: TransactionClient,
  rewrite: LessonRewrite,
  scope: FixScope,
): Promise<Resolution<Stored>> {
  const lesson =
    scope.kind === "company"
      ? await db.orm.public.Lesson.where((row) =>
          and(
            row.chapters.some((chapter) =>
              chapter.chapter.some((chapterRow) =>
                chapterRow.courses.some((course) =>
                  course.course.some((courseRow) => courseRow.archivedAt.isNull()),
                ),
              ),
            ),
            row.contentStatus.eq("completed"),
            row.id.eq(rewrite.id),
            row.organizationId.eq(scope.organizationId),
            row.setAsideAt.isNull(),
          ),
        ).first()
      : null;

  if (!lesson) {
    return refuse("The lesson can't be written again: it was archived, or it has no screens yet.");
  }

  return {
    effects: [],
    ok: true,
    stored: {
      ...rewrite,
      editId: await findCompanyEdit(db, lesson.id),
      model: "Lesson",
      op: "rewrite",
    },
    unit: { id: lesson.id, kind: "lesson" },
  };
}

/**
 * Writes one of a company's lessons again because something it teaches changed. Zoonk proposes it,
 * an admin approves it, and the writing starts then. An edit of the company's own made since the
 * proposal leaves it unapproved, since the approver read that nothing of theirs would go.
 */
export const lessonRewrite = defineFixHandler({
  apply: (tx, _stored, { fixId }) => oweRewrites(tx, fixId),
  audience: "company",
  model: "Lesson",
  named: ({ id }: LessonRewrite) => id,
  op: "rewrite",
  resolve: resolveLessonRewrite,
  revert: async () => refuse("The lesson was written again. Edit it to change it."),
  stored: storedSchema,
  table: sql`library_lessons`,
  targets: ({ id }) => [{ id, model: "Lesson", part: "screens" }],
  toProposed: ({ id, source, why }) => ({ id, source, why }),
});
