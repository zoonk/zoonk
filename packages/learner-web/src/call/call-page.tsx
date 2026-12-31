import { callSourceSchema } from "@zoonk/core/language/conversations/call-page-contract";
import { getCallPage } from "@zoonk/core/language/conversations/get-call-page";
import { getLanguageConversation } from "@zoonk/core/language/conversations/get-language-conversation";
import { listUnitCalls } from "@zoonk/core/language/conversations/list-unit-calls";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { LearnerProvider } from "../components/learn/learner-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { StoryHostView } from "../components/session/story-host-view";
import { type RouteProps } from "../i18n/route-props";
import { getTutorAsker } from "../lib/learn/tutor-viewer";
import { CallClient } from "./call-client";

type Props = RouteProps;

export async function getCallMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Conversation") };
}

async function Content({ searchParams }: Props) {
  const { kind, chapterId, goalId, task, scenarioId, from } = await searchParams;
  const source = callSourceSchema.safeParse({ chapterId, goalId, kind, scenarioId, task });

  const missing = <TaskNotFound />;

  if (!source.success || source.data.kind === "checkpoint") {
    return missing;
  }

  const isChoosing = source.data.kind === "personal" && !source.data.scenarioId;

  const [result, tutor, session, topics] = await Promise.all([
    getCallPage(source.data),
    getTutorAsker(),
    getLearnerSession(),
    isChoosing ? listUnitCalls({ goalId: source.data.goalId }) : null,
  ]);

  const origin =
    from === "exam" || from === "unit" || from === "plan" || from === "buddy" ? from : "speaking";

  if (!session || result.status === "unauthorized") {
    return <AuthGateScreen next={{ pathname: "/call", query: { ...source.data, from: origin } }} />;
  }

  if (result.status !== "ready") {
    return missing;
  }

  const existing = result.page.conversationId
    ? await getLanguageConversation(result.page.conversationId)
    : null;

  if (existing && existing.status !== "ready") {
    return missing;
  }

  const page = existing ? { ...result.page, intro: existing.conversation } : result.page;

  return (
    <LearnerProvider>
      <StoryHostView>
        <CallClient
          from={origin}
          key={JSON.stringify([
            session.user.id,
            source.data,
            result.page.previewId,
            result.page.conversationId,
          ])}
          page={page}
          source={source.data}
          topics={topics?.status === "ready" ? topics.calls : null}
          tutor={tutor}
          userId={session.user.id}
        />
      </StoryHostView>
    </LearnerProvider>
  );
}

export function CallPage(props: Props) {
  return (
    <Suspense
      fallback={
        <TaskSkeleton>
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-32 w-full" />
        </TaskSkeleton>
      }
    >
      <Content {...props} />
    </Suspense>
  );
}
