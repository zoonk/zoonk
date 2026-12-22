import { getMistakePattern } from "@zoonk/core/language/patterns/get-mistake-pattern";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { MainLearnProvider } from "../components/learn/main-learn-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { StoryHostView } from "../components/session/story-host-view";
import { type RouteProps } from "../i18n/route-props";
import { getLearnerBuddy } from "../lib/learn/learner-buddy";
import { PatternClient } from "./pattern-client";

type Props = RouteProps<"patternId">;

export async function getPatternMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Mistake pattern") };
}

function PatternSkeleton() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-3">
      <Skeleton className="size-9 rounded-lg" />
      <Skeleton className="h-8 w-2/3 rounded-lg" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="mt-auto h-11 w-full rounded-lg" />
    </main>
  );
}

async function PatternContent({ params, searchParams }: Props) {
  const [{ patternId }, query] = await Promise.all([params, searchParams]);
  // Opened from a day's block, the drill goes on to the day's next stop as other blocks do.
  const fromDay = typeof query.session === "string";

  const [result, buddy] = await Promise.all([getMistakePattern(patternId), getLearnerBuddy()]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={`/pattern/${patternId}`} />;
  }

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  return (
    <MainLearnProvider>
      <StoryHostView>
        <PatternClient
          buddy={buddy}
          continueHref={fromDay ? "/session" : undefined}
          pattern={result.pattern}
        />
      </StoryHostView>
    </MainLearnProvider>
  );
}

export function PatternPage(props: Props) {
  return (
    <Suspense fallback={<PatternSkeleton />}>
      <PatternContent {...props} />
    </Suspense>
  );
}
