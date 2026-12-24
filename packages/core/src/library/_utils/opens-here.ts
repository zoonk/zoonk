import "server-only";
import { prisma } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { canViewLibraryRow } from "./library-visibility";

/**
 * On a company's site, one of someone's own lessons or chapters opens only when their study there
 * made it. Everywhere else the caller's own query already settled who may open it.
 */
export async function opensHere(
  { organizationId }: LearnerScope,
  row: { id: string; kind: "chapter" | "lesson" },
): Promise<boolean> {
  if (!organizationId) {
    return true;
  }

  const { Chapter, Lesson } = prisma.orm.public;

  const found =
    row.kind === "chapter"
      ? await Chapter.where({ id: row.id })
          .select("id", "organizationId", "ownerId", "visibility")
          .first()
      : await Lesson.where({ id: row.id })
          .select("id", "organizationId", "ownerId", "visibility")
          .first();

  return found !== null && canViewLibraryRow(found, row.kind);
}

export async function stepOpensHere(learner: LearnerScope, stepId: string): Promise<boolean> {
  if (!learner.organizationId) {
    return true;
  }

  const step = await prisma.orm.public.Step.where({ id: stepId }).select("lessonId").first();

  return step !== null && opensHere(learner, { id: step.lessonId, kind: "lesson" });
}
