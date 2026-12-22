import { getLanguageConversation } from "@zoonk/core/language/conversations/get-language-conversation";
import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { MainLearnProvider } from "../components/learn/main-learn-provider";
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

async function ConversationContent({ params, searchParams }: Props) {
  const [{ conversationId, lang }, query] = await Promise.all([params, searchParams]);

  const [result, tutor] = await Promise.all([
    getLanguageConversation(conversationId),
    getTutorAsker(),
  ]);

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
    <MainLearnProvider>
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
    </MainLearnProvider>
  );
}

export function ConversationView(props: Props) {
  return (
    <Suspense fallback={<ConversationSkeleton />}>
      <ConversationContent {...props} />
    </Suspense>
  );
}
