import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getLanguageConversation } from "@zoonk/core/language/conversations/get-language-conversation";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { LearnerProvider } from "../components/learn/learner-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { StoryHostView } from "../components/session/story-host-view";
import { redirect } from "../i18n/navigation";
import { type RouteProps } from "../i18n/route-props";
import { getTutorAsker } from "../lib/learn/tutor-viewer";
import { ConversationClient } from "./conversation-client";

type Props = RouteProps<"conversationId">;

export async function getConversationMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Conversation") };
}

function ConversationSkeleton() {
  return (
    <TaskSkeleton aside={<Skeleton className="h-32 w-full" />}>
      <div className="flex flex-col gap-2">
        <Skeleton className="mb-1 h-5.5 w-28 rounded-sm" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-5 w-full" />
      </div>
      <Skeleton className="h-9 w-48" />
      <Skeleton className="with-aside:hidden h-32 w-full" />
    </TaskSkeleton>
  );
}

/** A call with its feedback no longer changes, so it's kept for the learner's browser and a link's prefetch draws it. Any other is read on each visit. */
async function loadGradedConversation(conversationId: string) {
  "use cache: private";

  const session = await getLearnerSession();

  if (session) {
    cacheTag(getUserProgressCacheTag(session.user.id), getGoalsCacheTag(session.user.id));
  }

  const result = await getLanguageConversation(conversationId);

  return result.status === "ready" && result.conversation.result?.feedback ? result : null;
}

async function ConversationContent({ params, searchParams }: Props) {
  const [{ conversationId, lang }, query] = await Promise.all([params, searchParams]);

  const [graded, tutor] = await Promise.all([
    loadGradedConversation(conversationId),
    getTutorAsker(),
  ]);

  const result = graded ?? (await getLanguageConversation(conversationId));

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={{ pathname: `/conversation/${conversationId}`, query }} />;
  }

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  if (result.conversation.runningMockId) {
    redirect({ href: `/mock/${result.conversation.runningMockId}`, locale: lang });
  }

  return (
    <LearnerProvider>
      <StoryHostView>
        <ConversationClient
          conversation={result.conversation}
          from={
            query.from === "exam" ||
            query.from === "plan" ||
            query.from === "buddy" ||
            query.from === "speaking" ||
            query.from === "unit"
              ? query.from
              : undefined
          }
          fromMock={uuidSchema().safeParse(query.mock).data ?? null}
          tutor={tutor}
        />
      </StoryHostView>
    </LearnerProvider>
  );
}

export function ConversationPage(props: Props) {
  return (
    <Suspense fallback={<ConversationSkeleton />}>
      <ConversationContent {...props} />
    </Suspense>
  );
}
