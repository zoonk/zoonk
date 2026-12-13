import { AuthGateScreen } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { StoryHostView } from "@/components/session/story-host-view";
import { redirect } from "@/i18n/navigation";
import { getTutorAsker } from "@/lib/learn/tutor-viewer";
import { getLanguageConversation } from "@zoonk/core/language/conversations/get-language-conversation";
import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ConversationClient } from "./conversation-client";

type Props = PageProps<"/[lang]/conversation/[conversationId]">;

export async function generateMetadata(): Promise<Metadata> {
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
      <Skeleton className="h-32 w-full lg:hidden" />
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
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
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

export default function ConversationPage(props: Props) {
  return (
    <Suspense fallback={<ConversationSkeleton />}>
      <ConversationContent {...props} />
    </Suspense>
  );
}
