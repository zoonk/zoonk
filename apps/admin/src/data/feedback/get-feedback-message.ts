import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";
import { findContentFeedbackHrefs, toContentKey } from "./_utils/content-feedback-hrefs";
import { parseFeedbackMessageContext } from "./_utils/feedback-message-context";

export const getFeedbackMessage = cacheAdminData(async (id: string) => {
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
  const content = contentId && contentKind ? { contentId, contentKind } : null;
  const hrefs = content ? await findContentFeedbackHrefs([content]) : new Map<string, string>();
  const schoolHref = context.screen === "schoolHelp" ? context.url : null;

  return {
    ...feedback,
    contentHref: content ? (hrefs.get(toContentKey(content)) ?? null) : schoolHref,
    context,
  };
});
