import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type FeedbackStatus, prisma } from "@zoonk/db";
import { parseFeedbackMessageContext } from "./_utils/feedback-message-context";

async function cachedListFeedbackMessages(limit: number, offset: number, status?: FeedbackStatus) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = { status };

  const [rows, total] = await Promise.all([
    prisma.feedback.findMany({
      include: {
        user: { select: { email: true, id: true, isAnonymous: true, name: true, username: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: offset,
      take: limit,
      where,
    }),
    prisma.feedback.count({ where }),
  ]);

  const messages = rows.map((row) => ({
    ...row,
    context: parseFeedbackMessageContext(row.context),
  }));

  return { messages, total };
}

export async function listFeedbackMessages({
  limit,
  offset,
  status,
}: {
  limit: number;
  offset: number;
  status?: FeedbackStatus;
}) {
  return cachedListFeedbackMessages(limit, offset, status);
}

export type ListedFeedbackMessage = Awaited<
  ReturnType<typeof listFeedbackMessages>
>["messages"][number];
