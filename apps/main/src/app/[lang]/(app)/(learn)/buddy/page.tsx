import { listBuddyConversations } from "@zoonk/core/lesson-questions/list-buddy-conversations";
import { Suspense } from "react";
import { type BuddyPageRead, handOverBuddyPage } from "./buddy-first-page";
import { canAskBuddy, findBuddyGoal, readBuddyConversation } from "./buddy-goal";
import { BuddyPage } from "./buddy-pages";

async function readCurrentConversation(): Promise<BuddyPageRead> {
  const [goal, canAsk] = await Promise.all([findBuddyGoal(), canAskBuddy()]);

  if (!goal || !canAsk) {
    return {};
  }

  const list = await listBuddyConversations({ goalId: goal.id });

  if (list.status !== "ready" || !list.currentId) {
    return {};
  }

  const thread = await readBuddyConversation({ conversationId: list.currentId, goalId: goal.id });

  return { conversationId: list.currentId, thread };
}

async function CurrentConversation() {
  const page = await handOverBuddyPage(readCurrentConversation);
  return <BuddyPage {...page} />;
}

/**
 * The layout stays mounted between the buddy's pages, so each page holds its own boundary. The mark
 * tells the layout's placeholder that only today's conversation decides the header's shape.
 */
export default function BuddyTabPage() {
  return (
    <>
      <span data-buddy-page="tab" hidden />
      <Suspense fallback={null}>
        <CurrentConversation />
      </Suspense>
    </>
  );
}
