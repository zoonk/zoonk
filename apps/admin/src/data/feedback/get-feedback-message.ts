import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db } from "@zoonk/db";
import { findContentFeedbackHref } from "./_utils/content-feedback-href";
import { parseFeedbackMessageContext } from "./_utils/feedback-message-context";

export async function getFeedbackMessage(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const feedback = await db.query.feedback.findFirst({
    where: { id },
    with: {
      user: { columns: { email: true, id: true, isAnonymous: true, name: true, username: true } },
    },
  });

  if (!feedback) {
    return null;
  }

  const context = parseFeedbackMessageContext(feedback.context);
  const { contentId, contentKind, schoolId } = context;
  const schoolHref = schoolId ? `/schools/${schoolId}` : null;

  return {
    ...feedback,
    contentHref:
      contentId && contentKind
        ? await findContentFeedbackHref({ contentId, contentKind })
        : schoolHref,
    context,
  };
}
