import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { canViewLibraryRow } from "../../library/_utils/library-visibility";
import { getLearnerSession } from "../../users/get-session";

export type ViewerLesson =
  | {
      organizationId?: string;
      isGuest: boolean;
      lesson: { id: string; identityKey: string; title: string };
      status: "ready";
      userId: string;
    }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Requires a learner or guest session; private lessons are visible only to their owner or team. */
export async function findViewerLesson(lessonId: string): Promise<ViewerLesson> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isUuid(lessonId)) {
    return { status: "notFound" };
  }

  const lesson = await prisma.lesson.findUnique({
    select: {
      id: true,
      identityKey: true,
      organizationId: true,
      ownerId: true,
      title: true,
      visibility: true,
    },
    where: { id: lessonId },
  });

  if (!lesson || !(await canViewLibraryRow(lesson, "lesson"))) {
    return { status: "notFound" };
  }

  return {
    ...(session.site && { organizationId: session.site.organizationId }),
    isGuest: session.user.isAnonymous === true,
    lesson: { id: lesson.id, identityKey: lesson.identityKey, title: lesson.title },
    status: "ready",
    userId: session.user.id,
  };
}
