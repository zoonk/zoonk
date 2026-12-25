import { GEMINI_LIVE_MODEL } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-model";
import { db, eq, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { languageConversationFixture } from "@zoonk/testing/fixtures/language";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { onTestFinished, vi } from "vitest";
import { toolBrowser } from "../../../../../../packages/auth/src/_test-utils/brand-tools";

function cleanupConnections(userId: string) {
  onTestFinished(async () => {
    await db
      .delete(tables.liveCallConnections)
      .where(eq(tables.liveCallConnections.userId, userId));
  });
}

export async function authenticatedCallFixture() {
  const user = await userFixture();

  const [chapter, goal] = await Promise.all([
    libraryChapterFixture({ language: "pt", targetLanguage: "en" }),
    goalFixture({ kind: "language", language: "pt", targetLanguage: "en", userId: user.id }),
  ]);

  const conversation = await languageConversationFixture({
    chapterId: chapter.id,
    goalId: goal.id,
    liveModel: GEMINI_LIVE_MODEL,
    minutes: 1,
    userId: user.id,
  });

  vi.mocked(headers).mockResolvedValue(await toolBrowser(user));

  cleanupConnections(user.id);
  return { conversationId: conversation.id, user };
}
