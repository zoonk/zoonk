import { AuthGateScreen } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { StoryHostView } from "@/components/session/story-host-view";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getPronunciationReviews } from "@zoonk/core/language/pronunciation/get-pronunciation-reviews";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { PronunciationClient } from "./pronunciation-client";

type Props = PageProps<"/[lang]/pronunciation">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Say it again") };
}

function PronunciationSkeleton() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-3">
      <Skeleton className="size-9 rounded-lg" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5.5 w-24 rounded-sm" />
        <Skeleton className="h-8 w-1/2 rounded-lg" />
        <Skeleton className="h-4 w-40 rounded-md" />
      </div>
      <Skeleton className="h-7.5 w-48 rounded-md" />
      <Skeleton className="mt-auto h-11 w-full rounded-lg" />
    </main>
  );
}

async function PronunciationContent({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;
  const { goal } = query;
  const goalId = typeof goal === "string" && isUuid(goal) ? goal : undefined;

  const [result, buddy] = await Promise.all([
    getPronunciationReviews({ goalId }),
    getLearnerBuddy(),
  ]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={{ pathname: "/pronunciation", query }} />;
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
        <PronunciationClient buddy={buddy} reviews={result.reviews} />
      </StoryHostView>
    </MainLearnProvider>
  );
}

export default function PronunciationPage(props: Props) {
  return (
    <>
      <PageStyles file="[lang]/pronunciation/page.tsx" />
      <Suspense fallback={<PronunciationSkeleton />}>
        <PronunciationContent {...props} />
      </Suspense>
    </>
  );
}
