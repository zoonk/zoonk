import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type FeedbackStatus, countRows, prisma } from "@zoonk/db";
import { parseFeedbackMessageContext } from "./_utils/feedback-message-context";

async function cachedListFeedbackMessages(limit: number, offset: number, status?: FeedbackStatus) {
  "use cache: private";
  await requireAdminRouteAccess();

  const matching = prisma.orm.public.Feedback.with(
    (messages) => status !== undefined && messages.where({ status }),
  );

  const [rows, total] = await Promise.all([
    matching
      .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
      .offset(offset)
      .limit(limit)
      .include("user", (user) => user.select("email", "id", "isAnonymous", "name", "username"))
      .all(),
    countRows(matching),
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
