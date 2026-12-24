import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";
import { findContentFeedbackHrefs, toContentKey } from "./_utils/content-feedback-hrefs";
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
  const { contentId, contentKind, schoolId } = context;
  const content = contentId && contentKind ? { contentId, contentKind } : null;
  const hrefs = content ? await findContentFeedbackHrefs([content]) : new Map<string, string>();
  const schoolHref = schoolId && `/schools/${schoolId}`;

  return {
    ...feedback,
    contentHref: content ? (hrefs.get(toContentKey(content)) ?? null) : schoolHref,
    context,
  };
}
