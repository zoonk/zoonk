import "server-only";
import { prisma } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { canViewLibraryRow } from "./library-visibility";

const ACCESS = { id: true, organizationId: true, ownerId: true, visibility: true } as const;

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

  const query = { select: ACCESS, where: { id: row.id } };

  const found =
    row.kind === "chapter"
      ? await prisma.chapter.findUnique(query)
      : await prisma.lesson.findUnique(query);

  return found !== null && canViewLibraryRow(found, row.kind);
}

export async function stepOpensHere(learner: LearnerScope, stepId: string): Promise<boolean> {
  if (!learner.organizationId) {
    return true;
  }

  const step = await prisma.step.findUnique({ select: { lessonId: true }, where: { id: stepId } });

  return step !== null && opensHere(learner, { id: step.lessonId, kind: "lesson" });
}
