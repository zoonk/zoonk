import "server-only";
import { type FeedbackContentKind, prisma } from "@zoonk/db";

/** Null for content with no page in Admin, and for a lesson, screen or explanation since deleted. */
export async function findContentFeedbackHref({
  contentId,
  contentKind,
}: {
  contentId: string;
  contentKind: FeedbackContentKind;
}): Promise<string | null> {
  switch (contentKind) {
    case "answerExplanation":
      return findAnswerExplanationHref(contentId);
    case "chapter":
    case "plan":
    case "planChange":
      return null;
    case "course":
      return `/courses/${contentId}`;
    case "item":
      return `/items/${contentId}`;
    case "lesson": {
      const lesson = await prisma.lesson.findUnique({
        select: { id: true },
        where: { id: contentId },
      });

      return lesson && `/lessons/${lesson.id}`;
    }
    case "lessonQuestion":
      return `/questions/${contentId}`;
    case "mediaAsset":
      return `/media/${contentId}`;
    case "step": {
      const step = await prisma.step.findUnique({
        select: { lessonId: true },
        where: { id: contentId },
      });

      return step && `/lessons/${step.lessonId}`;
    }
    default:
      return contentKind satisfies never;
  }
}

async function findAnswerExplanationHref(id: string): Promise<string | null> {
  const explanation = await prisma.answerExplanation.findUnique({
    select: { itemId: true, step: { select: { lessonId: true } } },
    where: { id },
  });

  if (explanation?.itemId) {
    return `/items/${explanation.itemId}`;
  }

  return explanation?.step ? `/lessons/${explanation.step.lessonId}` : null;
}
