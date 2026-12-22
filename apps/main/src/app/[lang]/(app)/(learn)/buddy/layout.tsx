import { listBuddyConversations } from "@zoonk/core/lesson-questions/list-buddy-conversations";
import { getBuddyStatus } from "@zoonk/core/milestones/get-buddy-status";
import { countGoalMistakes } from "@zoonk/core/mistakes/count-goal-mistakes";
import { getSession } from "@zoonk/core/users/get-session";
import { BuddyScreenSkeleton } from "@zoonk/learn/buddies/buddy-screen";
import { AuthGatePage } from "@zoonk/learner-web/components/auth-gate";
import { getReadAt } from "@zoonk/learner-web/lib/learn/read-at";
import { getStudyTimeZone } from "@zoonk/learner-web/lib/learner/learner-clock";
import { readReadyLessons } from "@zoonk/learner-web/lib/ready-lessons/read-ready-lessons";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { BuddyClient } from "./buddy-client";
import { readFirstBuddyPage } from "./buddy-first-page";
import { findBuddyGoal } from "./buddy-goal";
import { BuddyGoalStartClient } from "./buddy-goal-start-client";
import { BuddyPageContent, BuddyPages } from "./buddy-pages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your buddy") };
}

async function hasGoalMistake(goalId: string): Promise<boolean> {
  const result = await countGoalMistakes({ goalId });
  return result.status === "ready" && result.open + result.fixed > 0;
}

async function readConversations({ canAsk, goalId }: { canAsk: boolean; goalId: string }) {
  if (!canAsk) {
    return null;
  }

  const list = await listBuddyConversations({ goalId });

  if (list.status !== "ready") {
    return { conversations: [], currentId: null, nextCursor: null };
  }

  const { conversations, currentId, nextCursor } = list;
  return { conversations, currentId, nextCursor };
}

async function BuddyContent() {
  const [readAt, result, goal, session] = await Promise.all([
    getReadAt(),
    getStudyTimeZone().then((timeZone) => getBuddyStatus({ timeZone })),
    findBuddyGoal(),
    getSession(),
  ]);

  if (result.status !== "ready" || !session) {
    const t = await getExtracted();

    return (
      <AuthGatePage
        description={t("Your buddy answers your questions and adjusts your plan.")}
        next="/buddy"
        title={t("Your buddy")}
      />
    );
  }

  if (!goal) {
    const [firstPage, readyLessons] = await Promise.all([readFirstBuddyPage(), readReadyLessons()]);

    return (
      <BuddyPageContent firstPage={firstPage}>
        <BuddyGoalStartClient readyLessons={readyLessons} status={result.buddy} />
      </BuddyPageContent>
    );
  }

  const canAsk = !session.user.isAnonymous;

  const [hasMistake, conversations, firstPage] = await Promise.all([
    hasGoalMistake(goal.id),
    readConversations({ canAsk, goalId: goal.id }),
    readFirstBuddyPage(),
  ]);

  return (
    <BuddyPageContent firstPage={firstPage}>
      <BuddyClient
        canAsk={canAsk}
        conversations={conversations}
        goalId={goal.id}
        key={goal.id}
        readAt={readAt}
        situation={{ hasMistake, hasToday: Boolean(result.buddy.today) }}
        status={result.buddy}
        viewerId={session.user.id}
      />
    </BuddyPageContent>
  );
}

/**
 * The whole screen is drawn here, and the page under it only hands over the conversation its URL
 * names (`handOverBuddyPage`). So opening another conversation, or a new one getting its own
 * address, changes the turns alone: the list, the composer and an answer on its way stay as they
 * are. The page sits beside the screen, not inside it, so both are read at once.
 */
export default function BuddyLayout({ children }: LayoutProps<"/[lang]/buddy">) {
  return (
    <BuddyPages>
      {children}

      <Suspense fallback={<BuddyScreenSkeleton />}>
        <BuddyContent />
      </Suspense>
    </BuddyPages>
  );
}
