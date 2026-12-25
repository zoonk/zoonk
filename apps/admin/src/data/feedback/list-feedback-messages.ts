import "server-only";
import { matchingAny } from "@/data/_utils/matching-any";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type FeedbackStatus, type Filter, db, desc, matching, tables } from "@zoonk/db";
import { parseFeedbackMessageContext } from "./_utils/feedback-message-context";

async function cachedListFeedbackMessages(limit: number, offset: number, status?: FeedbackStatus) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = status ? ({ status } satisfies Filter<"feedback">) : {};

  const [rows, total] = await Promise.all([
    db.query.feedback.findMany({
      limit,
      offset,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where,
      with: {
        user: { columns: { email: true, id: true, isAnonymous: true, name: true, username: true } },
      },
    }),
    db.$count(tables.feedback, matchingAny(matching.feedback, where)),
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
