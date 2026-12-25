import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";
import { findContentFeedbackHref } from "./_utils/content-feedback-href";
import { parseFeedbackMessageContext } from "./_utils/feedback-message-context";

export async function getFeedbackMessage(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const feedback = await prisma.feedback.findUnique({
    include: {
      user: { select: { email: true, id: true, isAnonymous: true, name: true, username: true } },
    },
    where: { id },
  });

  if (!feedback) {
    return null;
  }

  const context = parseFeedbackMessageContext(feedback.context);
  const { contentId, contentKind } = context;

  return {
    ...feedback,
    contentHref:
      contentId && contentKind ? await findContentFeedbackHref({ contentId, contentKind }) : null,
    context,
  };
}
