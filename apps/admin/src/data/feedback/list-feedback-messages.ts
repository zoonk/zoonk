import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { type FeedbackStatus, countRows, prisma } from "@zoonk/db";
import { parseFeedbackMessageContext } from "./_utils/feedback-message-context";

const cachedListFeedbackMessages = cacheAdminData(
  async (limit: number, offset: number, status?: FeedbackStatus) => {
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
  },
);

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
