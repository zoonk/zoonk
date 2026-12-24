import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";
import { findContentFeedbackHrefs, toContentKey } from "./_utils/content-feedback-hrefs";
import { parseFeedbackMessageContext } from "./_utils/feedback-message-context";

export async function getFeedbackMessage(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const feedback = await prisma.orm.public.Feedback.where({ id })
    .include("user", (user) => user.select("email", "id", "isAnonymous", "name", "username"))
    .first();

  if (!feedback) {
    return null;
  }

  const context = parseFeedbackMessageContext(feedback.context);
  const { contentId, contentKind } = context;
  const content = contentId && contentKind ? { contentId, contentKind } : null;
  const hrefs = content ? await findContentFeedbackHrefs([content]) : new Map<string, string>();

  return {
    ...feedback,
    contentHref: content ? (hrefs.get(toContentKey(content)) ?? null) : null,
    context,
  };
}
