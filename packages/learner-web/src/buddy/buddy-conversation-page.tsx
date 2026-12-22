import { getBuddyConversationGoalId } from "@zoonk/core/lesson-questions/get-buddy-conversation-goal";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { Suspense } from "react";
import { LearnNotFound } from "../frame/learn-not-found";
import { type RouteProps } from "../i18n/route-props";
import { type BuddyPageRead, handOverBuddyPage } from "./buddy-first-page";
import { findBuddyGoal, readBuddyConversation } from "./buddy-goal";
import { BuddyPage } from "./buddy-pages";

async function readConversationPage(conversationId: string): Promise<BuddyPageRead> {
  const [goalId, goal, session] = await Promise.all([
    getBuddyConversationGoalId(conversationId),
    findBuddyGoal(),
    getLearnerSession(),
  ]);

  // Signed out, the layout asks to log in before anything is said about the conversation.
  if (!session) {
    return {};
  }

  if (!goalId) {
    return { conversationId, missing: <LearnNotFound bar={null} /> };
  }

  // The screen around a conversation (its list, the day's missions) is the active goal's. So one
  // of another goal, such as the one left open when the learner switched goals, isn't opened: the
  // layout opens the active goal's own in its place.
  if (goalId !== goal?.id) {
    return { conversationId, ofAnotherGoal: true };
  }

  return { conversationId, thread: await readBuddyConversation({ conversationId, goalId }) };
}

type Props = RouteProps<"conversationId">;

async function Conversation({ params }: Pick<Props, "params">) {
  const page = await handOverBuddyPage(async () => {
    const { conversationId } = await params;
    return readConversationPage(conversationId);
  });

  return <BuddyPage {...page} />;
}

export function BuddyConversationPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <Conversation params={params} />
    </Suspense>
  );
}
