import { AuthGateScreen } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { StoryHostView } from "@/components/session/story-host-view";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getMistakePattern } from "@zoonk/core/language/patterns/get-mistake-pattern";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { PatternClient } from "./pattern-client";

type Props = PageProps<"/[lang]/pattern/[patternId]">;

export async function generateMetadata(): Promise<Metadata> {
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
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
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

export default function PatternPage(props: Props) {
  return (
    <>
      <PageStyles file="[lang]/pattern/[patternId]/page.tsx" />
      <Suspense fallback={<PatternSkeleton />}>
        <PatternContent {...props} />
      </Suspense>
    </>
  );
}
